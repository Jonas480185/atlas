import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import type { SimEvent } from '../sim/events';
import { editEvent, getGlobe, removeEvent, select, showOverlay, useAtlas } from './store';
import { activeName, daysLeft } from './interventions';
import { shortView } from './layout';

const halfHeight = 32;
const labels: Record<SimEvent['kind'], [string, string]> = {
  passage: ['Traffic stopped', 'Reopen'],
  port: ['Traffic stopped', 'Reopen port'],
  blockade: ['Blockade level', 'Lift blockade'],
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
      const rails = wide && !s.scene && s.overlay !== 'market';
      const left = phone || s.scene && short ? 6 : short ? 137 : rails ? Math.max(252, Math.min(312, innerWidth * .195)) + 14 : 170;
      const right = innerWidth - (phone ? 6 : s.drawer || s.overlay === 'log' ? 390 : short ? 225
        : rails ? Math.max(330, Math.min(508, innerWidth * .295))
        : s.scene ? Math.max(250, Math.min(360, innerWidth * .217)) : 8);
      const top = short ? 46 : phone ? 152 : wide ? 90 : 104;
      const bottom = innerHeight - (short ? 64 : phone ? s.scene ? 228 : 171 : wide ? 90 : 102);
      for (let i = nodes.length - 1; i >= 0; i--) {
        const el = nodes[i] as HTMLElement, p = g.screen(+el.dataset.lon!, +el.dataset.lat!);
        const hidden = phone && (s.drawer || s.overlay === 'log') || s.scene &&
          (s.scene.shot !== 'map' || s.scene.detour && (short || nodes.length > 1 || phone && innerHeight < 750));
        if (!p || g.ctl.ride || s.tool || hidden || p.x < left + 35 || p.x > right - 35 || p.y < 48 || p.y > innerHeight - 80) {
          el.classList.remove('on');
          continue;
        }
        // Keep the ruler in a free rectangle. Shift its body to fit a
        // narrow map, but keep the leader anchored to the projected site.
        const width = +el.dataset.width!;
        const put = (x: number, y: number) => {
          el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
          el.style.setProperty('--pin', `${(p.x - x).toFixed(1)}px`);
        };
        const reserve = (x: number, y: number) => x >= left && x + width <= right &&
          y - halfHeight >= top && y + halfHeight <= bottom &&
          g.reserveDial(x - 2, y - halfHeight - 2, x + width + 2, y + halfHeight + 2);
        // In landscape, keep the comparison and its ship visible to the east.
        const x = p.x - width - 32;
        const side = short && p.y < innerHeight - 160 && el.dataset.reopen === 'true' && reserve(x, p.y);
        el.classList.toggle('side', side);
        if (side) {
          el.classList.add('on');
          el.classList.remove('below');
          put(x, p.y);
          continue;
        }
        let shown = false;
        for (const offset of [phone ? -56 : -68, 68, -142, 142]) {
          const y = p.y + offset;
          const west = !!s.scene && offset > 0;
          for (const flip of [west, !west]) {
            const x = Math.max(left, Math.min(right - width, p.x - (flip ? width - 20 : 20)));
            if (!reserve(x, y)) continue;
            put(x, y);
            el.style.setProperty('--stem', `${Math.abs(offset) - halfHeight}px`);
            el.classList.toggle('below', offset > 0);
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
  // The number describes the restriction. The event name sometimes
  // reports remaining capacity, the opposite quantity.
  const caption = multi && e.passage == null && e.gateway == null ? name : measure;
  const max = e.kind === 'tariff' ? 1.5 : 1, [v, setV] = useState(e.severity);
  const ref = useRef<SVGSVGElement>(null), held = useRef<number | null>(null);
  const left = useAtlas(s => s.review == null ? null : daysLeft(e, s.review));
  useEffect(() => {
    if (locked) held.current = null;
    if (held.current == null) setV(e.severity);
  }, [e.severity, locked]);
  const reopen = useAtlas(s => s.scene?.shot === 'map' && s.scene.id === e.id);
  const clamp = (n: number) => Math.max(.05, Math.min(max, Math.round(n * 20) / 20));
  const at = (x: PE) => {
    const r = ref.current!.getBoundingClientRect();
    return clamp(max * (x.clientX - r.left) / r.width);
  };
  const cancel = () => { held.current = null; setV(e.severity); };
  const commit = (n: number) => {
    held.current = null;
    setV(n);
    if (Math.abs(n - e.severity) > .004) editEvent(e.id, { severity: n });
  };
  const f = v / max;
  const go = () => {
    if (e.passage != null) select({ kind: 'passage', passage: e.passage });
    else if (e.gateway != null) select({ kind: 'port', port: e.gateway });
    else showOverlay('log');
  };
  const width = multi || locked ? 232 : e.kind === 'passage' ? 196 : 220;
  const percent = Math.round(v * 100);
  return <div className={`dial ${locked ? 'locked' : ''}`} data-reopen={reopen} data-lon={lon} data-lat={lat}
    data-width={width} style={{ width }}>
    <div className="cap">
      <button onClick={go} aria-label={`Inspect ${name}`} title={name}>{caption}</button>
      {locked ? <span>{left == null ? 'Open-ended' : `${left} days left`}</span>
        : <button className="end" onClick={() => removeEvent(e.id)} aria-label={reopen && e.passage != null ? `Reopen ${w.net.passages[e.passage].name}` : `End ${name}`}>{end}</button>}
    </div>
    <div className="ring" role={locked ? 'img' : 'slider'} tabIndex={locked ? -1 : 0} aria-disabled={locked}
      aria-label={`${name}: ${measure}${locked ? ' ' + percent + '%' : ''}`}
      aria-valuemin={locked ? undefined : 5} aria-valuemax={locked ? undefined : max * 100}
      aria-valuenow={locked ? undefined : percent} aria-valuetext={locked ? undefined : `${percent}%`}
      title={locked ? 'Recorded strength' : `${measure} · Drag or use arrow keys to adjust by 5 percentage points`}
      onPointerDown={x => {
        if (locked || !x.isPrimary || x.button !== 0) return;
        if (x.clientX > ref.current!.getBoundingClientRect().right + 5) return;
        held.current = x.pointerId;
        x.currentTarget.setPointerCapture(x.pointerId);
        setV(at(x));
      }}
      onPointerCancel={x => { if (x.pointerId === held.current) cancel(); }}
      onLostPointerCapture={x => { if (x.pointerId === held.current) cancel(); }}
      onPointerMove={x => { if (x.pointerId === held.current) setV(at(x)); }}
      onPointerUp={x => { if (x.pointerId === held.current) commit(at(x)); }}
      onKeyDown={x => {
        if (locked) return;
        if (held.current != null) {
          if (x.key === 'Escape') { x.preventDefault(); cancel(); }
          return;
        }
        const keys: Record<string, number> = {
          ArrowRight: v + .05, ArrowUp: v + .05, ArrowLeft: v - .05, ArrowDown: v - .05,
          PageUp: v + .25, PageDown: v - .25, Home: .05, End: max,
        };
        if (x.key === 'Delete') { x.preventDefault(); removeEvent(e.id); }
        else if (Object.hasOwn(keys, x.key)) { x.preventDefault(); commit(clamp(keys[x.key])); }
      }}>
      <svg ref={ref} viewBox="0 0 120 18" preserveAspectRatio="none" aria-hidden="true">
        <path className="rail" d="M0 9H120" />
        <path className="val" d={`M0 9H${120 * f}`} />
        <path className="calibration" d="M0 14H121" strokeDasharray="1 11" />
        <path className="knob" d={`M${120 * f} 3v12`} />
      </svg>
      <b>{percent}%</b>
    </div>
  </div>;
}
