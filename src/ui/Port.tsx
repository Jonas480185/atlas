import { useLayoutEffect, useState } from 'react';
import { CargoHandling } from './CargoHandling';
import { fmt } from './charts';
import { addEvents, beginStudy, getGlobe, importTrace, lookBack, say, select, setPlaying, useAtlas } from './store';
import type { Voyage } from '../sim/ships';

const lenses = { wide: 'Harbour', berth: 'Berth', tanks: 'Tanks', yard: 'Imports' };
type Lens = keyof typeof lenses | 'crane';

/** A port selection owns the orbit and lighting for as long as it is open.
 * Changing time in the free simulation leaves the camera where it is. */
function usePortView(port: number, lens: Lens, ship = -1) {
  const globe = getGlobe()!;
  const [revision, center] = useState(0);
  useLayoutEffect(() => {
    const view = globe.portView(port,lens,ship,lens === 'tanks' ? 2 : 6);
    if (!view) return;
    const c = globe.ctl.cur;
    const near = c.dist < 1.03 && Math.abs(view.lat-c.lat) < 1 && Math.cos((view.lon-c.lon)*Math.PI/180) > .999;
    if (lens === 'crane') globe.ports.handle(port,0);
    if (lens === 'yard') globe.ports.gauge(port,'yard',useAtlas.getState().snap!.arrivals[globe.w.gateways[port].area]);
    globe.ctl.fly(view,near ? 1.45 : 3.25);
    globe.ctl.orbit = true;
    return () => { globe.destination(null); };
  },[globe,port,lens,ship,revision]);
  return () => center(n => n+1);
}

function atPort(port: number) {
  const ships = getGlobe()!.ships.tracks;
  const docked: Voyage[] = [];
  for (const track of ships) {
    if (track && !track.v.nodes.length && track.v.to === port) docked.push(track.v);
  }
  return docked;
}
function inspect(v: Voyage) {
  // A class row can outlive a specific call when the clock is running.
  const calls = atPort(v.to).filter(s => s.cls === v.cls);
  const current = calls.find(s => s.id === v.id) ?? calls.find(s => s.laden) ?? calls[0];
  if (!current) { say('This ship has just left the port.'); return; }
  setPlaying(false);
  select({ kind: 'ship', id: current.id },false);
}

function Imports({ port }: { port: number }) {
  const { world, snap, busy } = useAtlas();
  const region = world!.gateways[port].area;
  const { day, arrivals } = snap!;
  const value = arrivals[region], name = world!.areas[region].name;
  const { points, low } = importTrace(region,Math.max(0,day-60),day);
  const gap = points[low];
  useLayoutEffect(() => {
    const p = getGlobe()!.ports;
    p.gauge(port,'yard',value);
  },[port,value]);
  return <div className="port-activity">
    <strong>National imports · {fmt.pct(value)}</strong>
    <p className="hint">Each bay stands for 1% of a normal day’s imports across {name}. The yard has room for 115%.</p>
    {gap && gap.day < day && gap.value < .999 &&
      <button className="link" disabled={busy} onClick={() => lookBack(gap.day)}>
        Visit day {gap.day} · {fmt.pct(gap.value)}
      </button>}
  </div>;
}

export function Port({ i }: { i: number }) {
  const { world, snap, busy, review } = useAtlas(), w = world!, p = w.gateways[i];
  const [days, setDays] = useState(14), [lens, aim] = useState<keyof typeof lenses>('wide');
  const center = usePortView(i,lens);
  const ships = atPort(i), distinct = new Map<number,Voyage>();
  for (const ship of ships) {
    if (!distinct.has(ship.cls) || (!distinct.get(ship.cls)!.laden && ship.laden)) distinct.set(ship.cls,ship);
  }
  const closed = snap!.events.some(e => e.gateway === i && e.severity >= .97);
  const trial = p.name === 'Rotterdam' ? 'suez' : p.name === 'Karachi' ? 'hormuz' : p.name === 'Los Angeles-Long Beach' ? 'china' : null;
  return <>
    <div className="ihead">
      <button className="text" onClick={() => { select(null); useAtlas.setState({ drawer: true }); }}>World figures</button>
      <h2>Port of {p.name}</h2><p>{w.areas[p.area].name}</p>
    </div>
    <section className="dock-detail">
      <div className="dock-nav" role="group" aria-label="View of port">
        {(Object.keys(lenses) as (keyof typeof lenses)[]).map(k =>
          <button key={k} data-lens={k} aria-pressed={k === lens} onClick={() => k === lens ? center() : aim(k)}>{lenses[k]}</button>)}
      </div>
      {lens === 'yard' ? <Imports port={i} /> : <div className="port-activity">
        <strong>{closed ? 'Port closed · cranes stopped' : ships.length ? `${ships.length} modelled ship${ships.length === 1 ? '' : 's'} in port` : 'No ships in port in this sample'}</strong>
        {!!ships.length && <p className="hint">Pick a ship to pause at its berth.</p>}
        {[...distinct.values()].sort((a,b) => a.cls-b.cls).map(v =>
          <button className="at-quay" key={v.cls} onClick={() => inspect(v)} data-class={v.cls} disabled={busy}>
            {w.classes[v.cls]}<span>{v.laden ? 'Laden' : 'In ballast'} ↗</span>
          </button>)}
      </div>}
      {trial && review == null && <button className="link port-trial" onClick={() => beginStudy(trial)} disabled={busy}>
        {trial === 'suez' ? 'Compare Suez closures' : trial === 'hormuz' ? 'Test restrictions at Hormuz' : 'Test a slowdown in China'} ↗
      </button>}
    </section>
    {!closed && <section>
      <div className="form"><label><span>Closed for</span><input type="range" min={2} max={120} step={1} value={days}
        onChange={e => setDays(+e.target.value)} /><b>{days} days</b></label>
        <button className="solid" disabled={busy} onClick={() => addEvents([{ kind: 'port', gateway: i, severity: 1, duration: days, label: `Port of ${p.name} closed` }])}>Close the port</button>
      </div>
      <p className="hint">Some cargo moves to other ports in {w.areas[p.area].name}. The rest waits.</p>
    </section>}
  </>;
}

export function Moored({ vessel }: { vessel: Voyage }) {
  const { world, snap, playing, review, busy } = useAtlas(), w = world!;
  const { to, id, cls, flow, laden } = vessel;
  const closed = snap!.events.some(e => e.gateway === to && e.severity >= .97);
  const [watch, show] = useState(false);
  const cargo = cls === 0 && laden && !closed;
  const handling = watch && cargo && !playing;
  const center = usePortView(to,handling ? 'crane' : 'berth',id);
  useLayoutEffect(() => { if (playing || !cargo) show(false); },[playing,cargo,review]);
  const source = laden && flow >= 0 && w.flows.d[flow] === to ? w.gateways[w.flows.o[flow]] : null;
  return <section className="dock-detail">
    <h3>{closed ? 'Port closed' : 'Alongside'} · {w.gateways[to].name}</h3>
    {source && <p className="hint">Cargo from {source.name}</p>}
    {handling ? <CargoHandling port={to} suspended={false} back={() => show(false)} />
      : <div className="act">
        {cargo && <button className="solid inspect-free" disabled={busy} onClick={() => { setPlaying(false); show(true); }}>
          {playing ? 'Pause and watch unloading' : 'Watch unloading'}
        </button>}
        <button className="solid" onClick={center}>Recenter</button>
      </div>}
    <button className="link port-trial" onClick={() => select({ kind: 'port', port: to })}>Explore this port ↗</button>
    <p className="hint">Each berth shows one sample ship. Crane movements illustrate handling while the port is open.</p>
  </section>;
}
