import { useEffect, useState } from 'react';
import type { PortLink } from '../sim/destinations';
import { Icon } from './Symbols';
import { getGlobe, select, useAtlas } from './store';

const displayShare = (value: number) => value > 0 && value < .0005 ? '<0.1%' : (value * 100).toFixed(1) + '%';

/** The two rankings share a numerator, tonnes routed through this passage.
 * Switching the denominator also switches the links on the globe. */
export function PortRanking({ gate, preview }: { gate: number; preview?: (port: PortLink | null) => void }) {
  const onMap = !!preview;
  const w = useAtlas(s => s.world)!;
  const data = useAtlas(s => s.destinations[gate]);
  const enabled = useAtlas(s => !s.intro && !s.scene && !s.riding && !s.sel && !s.bare && !s.drawer &&
    !s.overlay && !s.tray && !s.tool && !s.caption && s.fleet < 0 && s.review == null);
  const [focus, highlight] = useState<number | null>(null);
  const [dependency, setDependency] = useState(false);
  const links = dependency ? data.dependent : data.links;
  const place = w.net.passages[gate];
  useEffect(() => { preview?.(enabled ? links.find(l => l.port === focus) ?? null : null); },
    [preview, links, focus, enabled]);
  useEffect(() => {
    const g = getGlobe(), wide = matchMedia('(min-width: 980px) and (min-height: 641px)');
    if (!g || !enabled || !onMap) return;
    const update = () => g.showLinks(gate, wide.matches ? links : [], focus);
    wide.addEventListener('change', update);
    update();
    return () => {
      wide.removeEventListener('change', update);
      g.showLinks(gate, [], null);
    };
  }, [links, enabled, gate, focus, onMap]);

  const denominator = dependency ? 'Share of each port’s inbound cargo' : 'Share of cargo through the passage';
  return <div className="port-ranking">
    <div role="group" aria-label="Rank destination ports">
      {[false, true].map(mode => <button key={String(mode)} aria-pressed={dependency === mode}
        onClick={() => { highlight(null); setDependency(mode); }}>
        {mode ? 'Dependence' : 'Volume'}
      </button>)}
    </div>
    <div className="rank-note" aria-live="polite">{denominator}</div>
    <div className="port-rows">
      {links.map(({ port, tonnes, reliance }) => {
        const g = w.gateways[port], share = dependency ? reliance : tonnes / data.total;
        const name = g.name === 'Mumbai-Jawaharlal Nehru' ? 'Jawaharlal Nehru' : g.name;
        const title = `${g.name} · ${(tonnes / 1e6).toFixed(2)} Mt/year via ${place.name} · ${displayShare(reliance)} of inbound sea cargo`;
        return <button key={port} className="import-row" title={title}
          onPointerEnter={() => highlight(port)} onPointerLeave={() => highlight(null)}
          onFocus={() => highlight(port)} onBlur={() => highlight(null)}
          onClick={() => { highlight(null); select({kind: 'port', port}); }}>
          <em>{g.iso}</em><span>{name}</span>
          <i><u style={{width: 100 * (dependency ? reliance : tonnes / links[0].tonnes) + '%'}}/></i>
          <b>{displayShare(share)}</b>
        </button>;
      })}
      {!links.length && <p>No cargo assigned to this passage.</p>}
    </div>
    <button className="flow-source" onClick={() => useAtlas.setState({ model: true })}>
      Model baseline · {w.year}<Icon name="about"/>
    </button>
  </div>;
}
