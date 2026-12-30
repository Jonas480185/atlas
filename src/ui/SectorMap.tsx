import { useMemo, useState } from 'react';
import { BASKETS, type Basket } from '../sim/markets';
import type { Sample } from './store';
import { treemap } from './treemap';

const position = (n: number) => 100 * n + '%';
const percent = (n: number) => (n * 100).toFixed(1) + '%';
const points = (v: number) => Math.abs(v) < .005 ? '0.00' : (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2);

/** Keep the layout fixed while industry contributions change over time.
 * Position and area encode basket exposure, never the daily movement. */
export function SectorMap({ metric, point }: { metric: Basket; point: Sample }) {
  const groups = BASKETS[metric], impacts = point.factors[metric];
  const tiles = useMemo(() => treemap(groups.map(row => row.weight), 2), [groups]);
  const [picked, pick] = useState<number | null>(null);
  const [hover, preview] = useState<number | null>(null);
  const current = hover ?? picked;
  const largest = Math.max(...groups.map(row => row.weight));
  const peak = Math.max(.005, ...impacts.map(Math.abs));
  const moving = impacts.some(v => Math.abs(v) >= .005);
  return <figure className="sectors" aria-label="Simulated index by industry">
    <div className="sector-map" onPointerLeave={() => preview(null)}>
      {groups.map(({ label, weight }, i) => {
        const { x, y, width, height } = tiles[i];
        const value = impacts[i];
        const movement = Math.abs(value) < .005 ? 'flat' : value < 0 ? 'adverse' : 'relief';
        const fill = moving ? `color-mix(in srgb, var(--signal) ${9 + 35 * Math.abs(value) / peak}%, #0c1826)`
          : `color-mix(in srgb, hsl(${211 - 39 * weight / largest} 84% 61%) ${13 + 23 * Math.sqrt(weight / largest)}%, #0c1932)`;
        return <button type="button" className={moving ? movement : 'weight'} key={label}
          aria-label={`${label}, ${percent(weight)} of basket, ${points(value)} index points`}
          aria-pressed={picked === i} onClick={() => pick(picked === i ? null : i)}
          onPointerEnter={e => { if (e.pointerType === 'mouse') preview(i); }}
          onFocus={() => preview(i)} onBlur={() => preview(null)}
          style={{ left: position(x), top: position(y), width: position(width), height: position(height), background: fill }}>
          <span>{label}</span>
          <b>{moving ? points(value) : percent(weight)}</b>
        </button>;
      })}
    </div>
    <figcaption>{current == null
      ? <><b>Area by weight</b><span>{moving ? 'Change in index points' : `${groups.length} industry groups`}</span></>
      : <><b>{groups[current].label}</b><span>{percent(groups[current].weight)} · {points(impacts[current])} pts</span></>}
    </figcaption>
  </figure>;
}
