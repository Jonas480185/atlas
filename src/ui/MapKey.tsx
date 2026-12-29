import { useEffect, useRef, useState } from 'react';
import type { Layer } from '../globe/Globe';
import { fmt } from './charts';
import { getGlobe, setFleet, setLayer, useAtlas } from './store';

const LAYERS: [Layer, string, string, string][] = [['output', 'Output', '−', '+'], ['prices', 'Prices', '+', '−'], ['stocks', 'Stocks', 'run out', 'normal'], ['none', 'Off', '', '']];
const FLEET: [number, string, string][] = [[0, 'Containers and cars', 'box'], [1, 'Oil and gas', 'tank'], [2, 'Dry bulk', 'bulk']];
export function MapKey() {
  const { layer, fleet, span } = useAtlas(), end = (s: string) => (layer === 'stocks' ? s : `${s}${span * 100}%`), L = LAYERS.find((l) => l[0] === layer)!, [open, setOpen] = useState(innerWidth >= 1200);
  useEffect(() => {
    const wide = matchMedia('(min-width: 1200px)');
    const sync = () => setOpen(wide.matches);
    wide.addEventListener('change',sync);
    return () => wide.removeEventListener('change',sync);
  }, []);
  return (<div className={`key ${open ? '' : 'shut'}`}><button className="keybtn text" onClick={() => setOpen(!open)} aria-expanded={open}>Map key</button>{open && <>
    <div role="group" aria-label="Ships shown">{FLEET.map(([i, n, c]) => <button key={i} aria-pressed={fleet === i} className={fleet >= 0 && fleet !== i ? 'dim' : ''} onClick={() => setFleet(fleet === i ? -1 : i)}><i className={`hull ${c}`} />{n}</button>)}<span><i className="hull hot" />Waiting or rerouted</span></div>
    <div role="group" aria-label="Country colour"><em>Raise countries by</em>{LAYERS.map(([k, n]) => <button key={k} aria-pressed={layer === k} onClick={() => setLayer(k)}>{n}</button>)}{layer !== 'none' && <span className="ramp">{end(L[2])}<i className={layer} />{end(L[3])}</span>}</div></>}</div>);
}
/** Follows the pointer; updates the DOM directly to avoid rerenders on every move. */
export function Hover() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const g = getGlobe(), e = ref.current!; if (!g) return; g.onHover = (p, x, y) => {
    const s = useAtlas.getState(), w = s.world!, n = s.snap!; if (!p) { e.classList.remove('on'); return; } e.classList.add('on'); e.style.transform = `translate(${Math.min(x + 14, innerWidth - 220)}px,${y + 16}px)`;
    if (p.kind === 'area') { const a = p.area; e.textContent = ''; const b = document.createElement('b'); b.textContent = p.name; const v = s.layer === 'prices' ? `Prices ${fmt.pct(n.cpi[a])}` : s.layer === 'stocks' ? `Lowest stock ${Math.round(n.cover[a] * 100)}% of normal` : `Output ${fmt.pct(n.gdp[a])}`; e.append(b, v); if (w.areas[a].id !== p.iso) { const m = document.createElement('i'); m.textContent = `Modelled within ${w.areas[a].name}`; e.append(m); } }
    else if (p.kind === 'ship') { const v = g.ships.tracks[p.id].v; e.textContent = ''; const b = document.createElement('b'); b.textContent = w.classes[v.cls]; e.append(b, `${w.gateways[v.from].name} to ${w.gateways[v.to].name}`); } }; }, []);
  return <div className="hover" ref={ref} />;
}
