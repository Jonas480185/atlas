import { Diverge, fmt, Line } from './charts';
import { select, useAtlas, visibleHistory, type Sample } from './store';

type Key = Exclude<keyof Sample, 'day' | 'scheduledEnd' | 'factors'>;
const HEAD: { k: Key; name: string; note: string; f: (v: number) => string; base: number; pad: number; bad: 1 | -1 }[] = [
  { k: 'equity', name: 'Simulated world stocks', note: 'modelled producer earnings, normal = 100', f: v => (v * 100).toFixed(2), base: 1, pad: .01, bad: -1 },
  { k: 'gdp', name: 'World output', note: 'GDP against normal', f: (v) => fmt.pct(v, 2), base: 1, pad: 0.003, bad: -1 }, { k: 'cpi', name: 'Consumer prices', note: 'against normal', f: (v) => fmt.pct(v, 2), base: 1, pad: 0.003, bad: 1 },
  { k: 'arrivals', name: 'Goods arriving', note: 'value of goods imports cleared today against normal', f: (v) => fmt.pct(v, 1), base: 1, pad: 0.02, bad: -1 }, { k: 'energy', name: 'Oil, gas and coal price', note: 'against normal', f: (v) => fmt.pct(v, 0), base: 1, pad: 0.04, bad: 1 },
  { k: 'box', name: 'Container freight rate', note: 'against normal', f: fmt.x, base: 1, pad: 0.06, bad: 1 }, { k: 'tanker', name: 'Tanker freight rate', note: 'against normal', f: fmt.x, base: 1, pad: 0.06, bad: 1 }, { k: 'bulk', name: 'Dry bulk freight rate', note: 'against normal', f: fmt.x, base: 1, pad: 0.06, bad: 1 },
  { k: 'waiting', name: 'Ships at anchor, waiting', note: 'estimate', f: fmt.n, base: 0, pad: 60, bad: 1 }, { k: 'rerouted', name: 'Ships sent the long way', note: 'estimate, at sea now', f: fmt.n, base: 0, pad: 60, bad: 1 }];
export function WorldPanel() {
  const state = useAtlas(), { lanes } = state, s = state.snap!, w = state.world!, h = visibleHistory(state), x = h.map((q) => q.day);
  const hit = [...w.areas.keys()].slice(0, -1).filter((i) => w.areas[i].pop > 0).map((i) => ({ i, v: s.gdp[i] - 1 })).filter((q) => Math.abs(q.v) > 0.0005).sort((a, b) => a.v - b.v).slice(0, 8), span = Math.max(0.02, ...hit.map((q) => Math.abs(q.v)));
  return (<>
    <section><h2>The world, day {Math.floor(s.day)}</h2>
      <dl className="inds">{HEAD.map((q) => { const v = h.length ? h[h.length - 1][q.k] : q.base, off = Math.abs(v - q.base) > q.pad * 0.5; return <div key={q.k}><dt title={q.note}>{q.name}</dt><dd className={off && (v - q.base) * q.bad > 0 ? 'bad' : ''}>{q.f(v)}</dd><Line x={x} y={h.map((z) => z[q.k])} base={q.base} min={q.base - (q.base ? q.pad : 0)} max={q.base + q.pad} format={q.f} xLabel={(d) => `day ${Math.floor(d)}`} label={q.name} h={24} /></div>; })}</dl></section>
    <section><h2>Delivery times</h2>
      <table><thead><tr><th>Port to port, with handling</th><th>Normal</th><th>Now</th></tr></thead><tbody>{lanes.map((l) => { const dead = l.blocked > 0.97, cut = !dead && l.blocked > 0.05, up = cut || l.days > l.days0 * 1.02; return <tr key={l.name}><td>{l.name}{cut && <em>{Math.round(l.blocked * 100)}% of cargo stuck; the rest leaves from other ports</em>}</td><td>{fmt.days(l.days0)} d</td><td className={dead || up ? 'bad' : ''}>{dead ? 'stopped' : `${fmt.days(l.days)} d`}</td></tr>; })}</tbody></table></section>
    <section><h2>Hardest hit</h2>{hit.length ? <ul className="hit">{hit.map(({ i, v }) => <li key={i}><button onClick={() => select({ kind: 'area', area: i, iso: w.areas[i].id, name: w.areas[i].name })}><span>{w.areas[i].name}</span><Diverge v={v} span={span} /><b>{fmt.pct(1 + v)}</b></button></li>)}</ul> : <p className="hint">Every economy is at its normal output. Trigger an event to see who depends on what.</p>}</section>
  </>);
}
