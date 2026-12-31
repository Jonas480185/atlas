import { useEffect, useRef } from 'react';
import type { Layer, Pick } from '../globe/Globe';
import { Icon } from './Symbols';
import { fmt } from './charts';
import { formatGap, importGap } from './imports';
import { getGlobe, setFleet, setLayer, showOverlay, useAtlas } from './store';

const LAYERS: [Layer, string, string, string][] = [
  ['output', 'Output', '−', '+'],
  ['prices', 'Prices', '+', '−'],
  ['stocks', 'Inventories', 'run out', 'normal'],
  ['imports', 'Imports', '−', '+'],
  ['none', 'Off', '', ''],
];
const FLEET: [number, string, string][] = [[0, 'Containers and cars', 'box'], [1, 'Oil and gas', 'tank'], [2, 'Dry bulk', 'bulk']];

export function MapKey() {
  const { layer, fleet, span, overlay } = useAtlas();
  const open = overlay === 'layers';
  const [, name, low, high] = LAYERS.find(([k]) => k === layer)!;
  const end = (s: string) => layer === 'stocks' ? s : `${s}${span * 100}%`;
  return <div className={`key ${open ? '' : 'shut'}`}>
    <button className="keybtn text" onClick={() => showOverlay(open ? null : 'layers')}
      aria-label={`Map key · ${name}`} title={`Map key · ${name}`} aria-expanded={open}>
      <Icon name="layers" /><span>{layer === 'output' || layer === 'none' ? 'Layers' : name}</span>
    </button>
    {open && <div className="menu map-menu">
      <div role="group" aria-label="Ships shown">
        {FLEET.map(([i, n, c]) => <button key={i} aria-pressed={fleet === i} className={fleet >= 0 && fleet !== i ? 'dim' : ''} onClick={() => setFleet(fleet === i ? -1 : i)}><i className={`hull ${c}`} />{n}</button>)}
        <span><i className="hull hot" />Waiting or rerouted</span>
      </div>
      <div role="group" aria-label="Country colour">
        <em>Country heights</em>
        {LAYERS.map(([k, n]) => <button key={k} aria-pressed={layer === k} onClick={() => setLayer(k)}>{n}</button>)}
        {layer !== 'none' && <span className="ramp">{end(low)}<i className={layer} />{end(high)}</span>}
      </div>
    </div>}
  </div>;
}

/** Keep pointer movement off the React render path. Percentages in translate
 * refer to the tooltip's own dimensions, avoiding forced layout reads. */
export function Hover() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const g = getGlobe(), node = ref.current;
    if (!g || !node) return;
    const name = document.createElement('b'), value = document.createTextNode(''), note = document.createElement('i');
    node.replaceChildren(name, value, note);
    let target: Pick = null;
    const update = () => {
      const { world: w, snap, layer } = useAtlas.getState();
      if (!w || !snap) return;
      if (target?.kind === 'area') {
        const a = target.area;
        name.textContent = target.name;
        note.textContent = w.areas[a].id === target.iso ? '' : `Modelled within ${w.areas[a].name}`;
        switch (layer) {
          case 'output': value.data = `Output ${fmt.pct(snap.gdp[a])}`; break;
          case 'prices': value.data = `Prices ${fmt.pct(snap.cpi[a])}`; break;
          case 'stocks': value.data = `Lowest inventory ${Math.round(snap.cover[a] * 100)}% of normal`; break;
          case 'imports': value.data = `Imports ${fmt.pct(snap.arrivals[a], 2)} · ${formatGap(importGap(w, snap, a))}/day`; break;
          case 'none': value.data = ''; break;
        }
      } else if (target?.kind === 'ship') {
        const v = g.ships.tracks[target.id]?.v;
        if (!v) { node.classList.remove('on'); return; }
        name.textContent = w.classes[v.cls];
        value.data = `${w.gateways[v.from].name} to ${w.gateways[v.to].name}`;
        note.textContent = '';
      } else { node.classList.remove('on'); return; }
      node.classList.add('on');
    };
    g.onHover = (p, x, y) => {
      const same = p?.kind === 'area' && target?.kind === 'area' && p.iso === target.iso
        || p?.kind === 'ship' && target?.kind === 'ship' && p.id === target.id;
      target = p;
      if (!same) update();
      if (!p) return;
      const left = x + 262 < innerWidth ? `${x + 14}px` : `calc(${x - 14}px - 100%)`;
      const top = y < innerHeight / 2 ? `${y + 16}px` : `calc(${y - 16}px - 100%)`;
      node.style.transform = `translate(clamp(8px, ${left}, 100vw - 100% - 8px), clamp(8px, ${top}, 100vh - 100% - 8px))`;
    };
    const stop = useAtlas.subscribe((state, last) => {
      if (target && (state.snap !== last.snap || state.layer !== last.layer)) update();
    });
    return () => { stop(); g.onHover = () => {}; };
  }, []);
  return <div className="hover" ref={ref} />;
}
