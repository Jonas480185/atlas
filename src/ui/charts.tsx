import { useId, useRef, useState } from 'react';

const pct = (v: number, d = 1) => { const x = (v - 1) * 100, r = Math.abs(x) < 0.5 / 10 ** d ? 0 : x; return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(d)}%`; };
export const fmt = { pct, x: (v: number) => `${v.toFixed(2)}×`, n: (v: number) => Math.round(v).toLocaleString('en-US'), days: (v: number) => (v < 9.95 ? v.toFixed(1) : Math.round(v).toString()) };

/** Small line chart with a baseline and a hover readout. One series, one axis. */
export function Line({ x, y, base, h = 34, format, xLabel, min, max, label, area }: { x: number[]; y: number[]; base?: number; h?: number; format: (v: number) => string; xLabel: (x: number) => string; min?: number; max?: number; label: string; area?: boolean }) {
  const [at, setAt] = useState<number | null>(null), ref = useRef<SVGSVGElement>(null), id = useId(), W = 260, n = x.length;
  const lo = Math.min(min ?? Infinity, ...y, base ?? Infinity), hi = Math.max(max ?? -Infinity, ...y, base ?? -Infinity), sp = hi - lo || 1, x0 = x[0] ?? 0, xs = (x[n - 1] ?? 1) - x0 || 1;
  const X = (v: number) => ((v - x0) / xs) * W, Y = (v: number) => 3 + (1 - (v - lo) / sp) * (h - 6), d = y.map((v, i) => `${i ? 'L' : 'M'}${X(x[i]).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const move = (cx: number) => { const r = ref.current!.getBoundingClientRect(), t = x0 + ((cx - r.left) / r.width) * xs; let b = 0; for (let i = 1; i < n; i++) if (Math.abs(x[i] - t) < Math.abs(x[b] - t)) b = i; setAt(b); };
  const k = at != null && at < n ? at : null;
  return (
    <div className="line" style={{ height: h }}>
      <svg ref={ref} viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" role="img" aria-label={`${label}: now ${n ? format(y[n - 1]) : 'no data'}`} onPointerMove={(e) => move(e.clientX)} onPointerLeave={() => setAt(null)}>
        {area && <path d={`${d}L${W} ${h}L0 ${h}Z`} className="fill" id={id} />}
        {base != null && <line x1={0} x2={W} y1={Y(base)} y2={Y(base)} className="base" />}
        {n > 1 && <path d={d} className="stroke" />}
        {k != null && <line x1={X(x[k])} x2={X(x[k])} y1={0} y2={h} className="cross" />}
      </svg>
      {n > 1 && k == null && <i className="end" style={{ top: Y(y[n - 1]) }} />}
      {k != null && <><i className="end" style={{ top: Y(y[k]), left: `${(X(x[k]) / W) * 100}%` }} /><output style={{ left: `${Math.max(14, Math.min(82, (X(x[k]) / W) * 100))}%` }}><b>{format(y[k])}</b> {xLabel(x[k])}</output></>}
    </div>
  );
}
/** Horizontal bar growing from the centre: losses left, gains right. */
export function Diverge({ v, span }: { v: number; span: number }) { const f = Math.max(-1, Math.min(1, v / span)); return <span className="div" aria-hidden><i className={f < 0 ? 'neg' : 'pos'} style={{ width: `${Math.abs(f) * 50}%`, [f < 0 ? 'right' : 'left']: '50%' }} /></span>; }
