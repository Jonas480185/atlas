import { useEffect, useState } from 'react';
import { PortRanking } from './PortRanking';
import { Vessels } from '../globe/vessels';
import type { Pick } from '../globe/Globe';
import { Diverge, fmt, Line } from './charts';
import { formatGap, importGap } from './imports';
import './imports.css';
import { portClosure, portTitle } from './interventions';
import { closePassage } from './scenarios';
import { addEvents, getGlobe, leave, observePassage, openTraffic, ride, select, setPlaying, useAtlas } from './store';

const Head = ({ t, sub }: { t: string; sub: string }) => <div className="ihead"><button className="text" onClick={() => { select(null); useAtlas.setState({ drawer: true }); }}>World figures</button><h2>{t}</h2><p>{sub}</p></div>;
const usd = (b: number) => (b >= 1000 ? `$${(b / 1000).toFixed(1)}tn` : b >= 10 ? `$${Math.round(b)}bn` : `$${b.toFixed(1)}bn`);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ym = (v: number) => `${MON[(v % 100) - 1]} ${Math.floor(v / 100)}`;

function Area({ sel }: { sel: Extract<Pick, { kind: 'area' }> }) {
  const { world, detail: d, snap, review } = useAtlas(), w = world!, a = w.areas[sel.area], group = a.id !== sel.iso;
  const gap = importGap(w, snap!, sel.area);
  return (<>
    <Head t={sel.name} sub={group ? `Modelled together with its neighbours as ${a.name}` : `${fmt.n(a.pop / 1e6)} million people`} />
    <section><dl className="pair area-readings">
      <div><dt>Output</dt><dd>{fmt.pct(snap!.gdp[sel.area], 2)}</dd></div>
      <div><dt>Consumer prices</dt><dd>{fmt.pct(snap!.cpi[sel.area], 2)}</dd></div>
      <div><dt>Goods imports</dt><dd>{fmt.pct(snap!.arrivals[sel.area], 2)}</dd></div>
      <div><dt>Daily gap · USD</dt><dd className={gap <= -.5 ? 'below' : gap >= .5 ? 'above' : undefined}>{formatGap(gap)}</dd></div>
    </dl>
      <p className="hint">Goods cleared on day {Math.floor(snap!.day)} across all transport modes, compared with a normal day at {w.year} prices. Late deliveries can push imports above normal.</p>
      {!group && <div className="act"><button className="solid" onClick={() => addEvents([{ kind: 'blockade', area: sel.area, severity: 1, duration: 60, label: `Blockade of ${a.name}` }])}>Blockade, 60 days</button><button className="solid" onClick={() => addEvents([{ kind: 'output', area: sel.area, severity: 0.25, duration: 45, label: `Lockdown in ${a.name}` }])}>Lockdown, 45 days</button></div>}</section>
    {review != null ? <p className="hint">Return to the current day for industries and trading partners.</p> : !d ? <p className="hint">Reading the accounts</p> : <>
      <section><h3>Sea passages it depends on</h3><ul className="bars">{d.exposure.slice(0, 6).map((e) => <li key={e.passage}><button onClick={() => select({ kind: 'passage', passage: e.passage })}><span className="sea">{w.net.passages[e.passage].name}</span><i style={{ width: `${Math.min(100, e.share * 100)}%` }} className={snap!.severity[e.passage] > 0.02 ? 'hot' : ''} /><b>{Math.round(e.share * 100)}%</b></button></li>)}</ul><p className="hint">Share of its seaborne trade by value that normally passes each point.</p></section>
      <section><h3>Industries</h3><table><thead><tr><th /><th>Output</th><th>Inventory</th><th>Price</th></tr></thead><tbody>{d.sectors.map((q, i) => ({ q, i })).filter(({ q }) => q.share > 0.002).map(({ q, i }) => <tr key={i}><td>{w.sectors[i]}</td><td className={q.out < 0.99 ? 'bad' : ''}>{fmt.pct(q.out)}</td><td className={i < w.G && q.cover < 0.85 ? 'bad' : ''}>{i < w.G ? `${Math.round(q.cover * 100)}%` : ''}</td><td className={q.price > 1.01 ? 'bad' : ''}>{fmt.pct(q.price)}</td></tr>)}</tbody></table></section>
      <section><h3>Largest imports</h3><Partners rows={d.suppliers} /></section><section><h3>Largest exports</h3><Partners rows={d.customers} /></section></>}
  </>);
}
function Partners({ rows }: { rows: { area: number; sector: number; usdBn: number; now: number }[] }) {
  const w = useAtlas((s) => s.world)!; return <table><thead><tr><th /><th>A year</th><th>Shipping now</th></tr></thead><tbody>{rows.slice(0, 8).map((r) => <tr key={`${r.area}-${r.sector}`}><td>{w.areas[r.area].name}<em>{w.sectors[r.sector].toLowerCase()}</em></td><td>{usd(r.usdBn)}</td><td className={r.now < 0.95 ? 'bad' : ''}>{Math.round(r.now * 100)}%</td></tr>)}</tbody></table>;
}
function PassageView({ i }: { i: number }) {
  const { world, snap, pass0 } = useAtlas(), w = world!, p = w.net.passages[i], [sev, setSev] = useState(1), [days, setDays] = useState(30), o = w.portwatch[p.pw], n = snap!.passMt[i], b = pass0[i];
  const obs = o && { x: o.ym.slice(0, -1), y: o.n.slice(0, -1) };
  return (<>
    <Head t={p.name} sub={`${b.toFixed(1)} million tonnes of cargo a day in normal times`} />
    <section><dl className="pair"><div><dt>Cargo now</dt><dd className={n < b * 0.95 ? 'bad' : ''}>{n.toFixed(1)} Mt a day</dd></div><div><dt>Against normal</dt><dd>{b > 0.02 ? fmt.pct(n / b, 0) : 'little traffic'}</dd></div></dl></section>
    <section><h3>Simulate a restriction</h3><div className="form"><label><span>Traffic stopped</span><input type="range" min={0.1} max={1} step={0.05} value={sev} onChange={(e) => setSev(+e.target.value)} /><b>{Math.round(sev * 100)}%</b></label><label><span>For</span><input type="range" min={5} max={365} step={5} value={days} onChange={(e) => setDays(+e.target.value)} /><b>{days >= 365 ? 'no end' : `${days} days`}</b></label><button className="solid" onClick={() => addEvents([closePassage(w, p.id, sev, days >= 365 ? null : days)])}>{sev >= 0.97 ? 'Close passage' : 'Apply restriction'}</button></div></section>
    <section className="inspect-ports"><h3>{p.name} · Destinations</h3><PortRanking gate={i}/></section>
    {obs && <section>
      <h3>Observed traffic · {p.pw}</h3>
      {p.id === 'horn' && <p className="hint">The Magellan Strait is a separate route north of Cape Horn. The simulation above covers Cape Horn.</p>}
      {p.id === 'danish' && <p className="hint">The Oresund Strait is one of the Danish straits. The simulation above covers the full group.</p>}
      <Line x={obs.x.map((_, k) => k)} y={obs.y} min={0} h={84} area format={(v) => `${fmt.n(v)} a day`} xLabel={(k) => ym(obs.x[Math.round(k)])} label={`Observed daily transits at ${p.pw}`} />
      <div className="axis"><span>{ym(obs.x[0])}</span><span>{ym(obs.x[obs.x.length - 1])}</span></div>
      <p className="hint">IMF PortWatch · Monthly average of daily ship transits across all vessel sizes.</p>
      <button className="link passage-link" onClick={() => { observePassage(p.pw); openTraffic(); }}>Compare passage history</button>
    </section>}
  </>);
}
function Port({ i }: { i: number }) {
  const w = useAtlas((s) => s.world)!, g = w.gateways[i], [days, setDays] = useState(14);
  return (<><Head t={portTitle(g.name)} sub={w.areas[g.area].name} /><section><div className="form"><label><span>Closed for</span><input type="range" min={2} max={120} step={1} value={days} onChange={(e) => setDays(+e.target.value)} /><b>{days} days</b></label><button className="solid" onClick={() => addEvents([portClosure(i, g.name, { severity: 1, duration: days })])}>Close the port</button></div><p className="hint">Part of its cargo moves to other ports in {w.areas[g.area].name}. The rest waits.</p></section></>);
}
function Ship({ id }: { id: number }) {
  const { world, snap, perMarker, riding, review } = useAtlas(), w = world!, [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 400); return () => clearInterval(t); }, []);
  const g = getGlobe(), T = g?.ships.tracks[id]; if (!T || !g) return null; const v = T.v, docked = !v.nodes.length, day = g.day, L = T.cum[T.cum.length - 1], s = Vessels.along(v, L, day), waits = !docked && v.stop >= 0 && s >= v.stop - 0.5 && !(day >= v.resume); void snap;
  const go = (i: number) => select({ kind: 'port', port: i });
  return (<><Head t={`${w.classes[v.cls]}, ${v.laden ? 'laden' : 'in ballast'}`} sub={`One marker stands for about ${perMarker.toFixed(1)} ships`} /><section><div className="act"><button className="solid" disabled={review != null || T.cum.length < 2} onClick={() => (riding ? leave() : ride(id))}>{riding ? 'Step off' : 'Ride along'}</button></div></section><section>
    <table><tbody><tr><td>From</td><td><button className="link" onClick={() => go(v.from)}>{w.gateways[v.from].name}</button></td></tr><tr><td>To</td><td><button className="link" onClick={() => go(v.to)}>{w.gateways[v.to].name}</button></td></tr><tr><td>Status</td><td className={waits || v.status === 2 ? 'bad' : ''}>{docked ? 'In port' : waits ? 'Waiting at anchor' : v.status === 2 ? 'Rerouted' : 'Sailing'}</td></tr><tr><td>Speed</td><td>{docked || waits ? 0 : (v.speed / 44.45).toFixed(1)} knots</td></tr><tr><td>Distance left</td><td>{fmt.n((L - s) / 1.852)} nautical miles</td></tr><tr><td>Days at sea</td><td>{docked ? 0 : Math.max(0, day - v.departed).toFixed(0)}</td></tr></tbody></table>
    <p className="hint">Ships are illustrative. They follow real cargo volumes between real ports, not named vessels.</p></section></>);
}
export function Inspector({ sel }: { sel: NonNullable<Pick> }) { return sel.kind === 'area' ? <Area key={sel.iso} sel={sel} /> : sel.kind === 'passage' ? <PassageView key={sel.passage} i={sel.passage} /> : sel.kind === 'port' ? <Port key={sel.port} i={sel.port} /> : <Ship id={sel.id} />; }
void Diverge; void setPlaying;
