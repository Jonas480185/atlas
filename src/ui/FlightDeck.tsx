import { useEffect, useRef } from 'react';
import { Icon } from './Symbols';
import { fmt } from './charts';
import { portTitle } from './interventions';
import { shortView } from './layout';
import { launchClosure, overview, visitDestination, type Scene } from './focus';
import { observedName } from './terminal';
import { Vantage } from './Vantage';
import { Locator } from './Locator';
import { endStory, getGlobe, importTrace, ride, select, useAtlas } from './store';
import './suez.css';

function ImportTrend({ area, since, day }: { area: number; since: number; day: number }) {
  const { points, low } = importTrace(area, since, day);
  if (points.length < 2) return null;
  const first = points[0], last = points[points.length - 1], trough = points[low];
  const min = Math.min(.99, trough.value), max = Math.max(1, ...points.map(p => p.value));
  const x = (d: number) => 3 + 92 * (d - first.day) / (last.day - first.day);
  const y = (v: number) => 3 + 20 * (max - v) / (max - min);
  const path = points.map(({ day, value }) => `${x(day).toFixed(1)},${y(value).toFixed(1)}`).join(' ');
  const label = trough.value >= .999 ? `Since day ${first.day}`
    : last.value - trough.value >= .001 ? `Day ${trough.day} low · ${fmt.pct(trough.value)}`
    : `Low on day ${trough.day}`;
  return <div className="import-trend">
    <svg viewBox="0 0 98 26" role="img" aria-label={`Daily imports from day ${first.day} to ${last.day}. Dashed line at normal.`}>
      <path d={`M3 ${y(1)}h92`} strokeDasharray="3 3" stroke="#90aebc" />
      <polyline points={path} fill="none" stroke="#ffce82" strokeWidth="1.6" />
      <circle cx={x(trough.day)} cy={y(trough.value)} r="2.6" fill="#ffce82" />
    </svg>
    <span>{label}</span>
  </div>;
}

function Destination({ port, since }: { port: number; since: number }) {
  const { snap, world } = useAtlas();
  if (!world || !snap) return null;
  const { area, name } = world.gateways[port], region = world.areas[area], sector = snap.coverSector[area];
  return <div className="suez visible detour at-port">
    <button className="return-globe" onClick={overview}><Icon name="back"/> Overview</button>
    <div className="callout course">
      <button className="dismiss" onClick={endStory} aria-label="Hide destination figures"><Icon name="close" /></button>
      <strong>{portTitle(name)}</strong>
      <p>{region.name} vs normal · Day {Math.floor(snap.day)}</p>
      <dl><dt>Imports today</dt><dd>{fmt.pct(snap.arrivals[area])}</dd></dl>
      <ImportTrend area={area} since={since} day={snap.day} />
      <dl>
        {sector >= 0 && <><dt>{world.sectors[sector]} inventory</dt><dd>{fmt.pct(snap.cover[area])}</dd></>}
        <dt>Output</dt><dd>{fmt.pct(snap.gdp[area], 2)}</dd>
      </dl>
      <button className="explore" onClick={() => select({ kind: 'area', area, iso: region.id, name: region.name })}>View industries <Icon name="external" /></button>
    </div>
  </div>;
}

/** Draw a single projected leader without reconciling the HUD every frame. */
function Leader({ vessel }: { vessel: number }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const g = getGlobe(), node = ref.current;
    if (!g || !node) return;
    const label = node.parentElement!.querySelector<HTMLElement>('.callout')!;
    const path = node.querySelector('path')!, pin = node.querySelector('g')!;
    let box = label.getBoundingClientRect();
    const measure = () => { box = label.getBoundingClientRect(); };
    const draw = () => {
      const p = g.shipScreen(vessel);
      const phone = innerWidth < 860 && !shortView();
      const visible = p && box.width && p.y > (shortView() ? 52 : 100) && p.y < innerHeight - (phone ? 206 : 96)
        && p.x >= 20 && p.x < innerWidth - 16 && (phone || p.x < box.left - 10);
      node.style.visibility = visible ? '' : 'hidden';
      if (!visible || !p) return;
      const x = Math.round(p.x), y = Math.round(p.y);
      pin.setAttribute('transform', `translate(${x} ${y})`);
      const sy = box.y + box.height * .5;
      path.setAttribute('d', phone || shortView() ? '' : `M${box.left} ${sy}H${box.left - Math.min(80, (box.left - x) / 2)}L${x} ${y}`);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(label);
    draw();
    g.overlays.add(draw);
    addEventListener('resize', measure);
    return () => { g.overlays.delete(draw); resize.disconnect(); removeEventListener('resize', measure); };
  }, [vessel]);
  return <svg ref={ref} className="leader" aria-hidden="true">
    <path/><g><circle r="13"/><circle r="9"/></g>
  </svg>;
}

function PassageData({ gate }: { gate: number }) {
  const normal = useAtlas(s => s.pass0[gate]), value = useAtlas(s => s.snap!.passMt[gate]);
  const snap = useAtlas(s => s.snap)!;
  const held = getGlobe()!.ships.tracks.reduce((n, track) =>
    n + Number(track.v.held === gate && track.v.nodes.length > 0 && track.v.resume > snap.day), 0);
  const max = Math.max(.001, value, normal);
  return <div className="cargo-flow">
    <div>Cargo flow <span>Mt/day</span></div>
    {[normal, value].map((n, i) => <div key={i}>
      {i ? 'Current' : 'Baseline'}<i><u style={{ width: `${100 * n / max}%` }}/></i><b>{n.toFixed(2)}</b>
    </div>)}
    {held > 0 && <p className="holds">{held} model {held === 1 ? 'ship' : 'ships'} waiting or due to stop</p>}
  </div>;
}

function VoyageTime({ detour }: { detour: NonNullable<Scene['detour']> }) {
  const { eta, t0 } = detour.track.v;
  const revised = eta - t0, original = Math.max(0, revised - detour.extraDays);
  if (!(revised > 0)) return null;
  return <div className="voyage-time">
    <span>Sailing time from diversion point</span>
    {[original, revised].map((days, index) => <div key={index}>
      {index ? 'Revised' : 'Original'}<i style={{ width: `${100 * days / revised}%` }}/><b>{days.toFixed(1)} d</b>
    </div>)}
  </div>;
}

function Station({ scene }: { scene: Scene }) {
  const world = useAtlas(s => s.world)!;
  const { port, event, shot, detour } = scene, { passage, area } = event;
  const gate = passage != null ? world.net.passages[passage] : null;
  const at = gate && passage != null ? getGlobe()!.marks.gates[passage]
    : port != null ? world.gateways[port] : world.areas[area!];
  const name = gate?.name ?? (port != null ? portTitle(world.gateways[port].name) : world.areas[area!].name);
  const map = shot === 'map' || shot === 'pullback';
  const region = area ?? (port != null ? world.gateways[port].area : null);
  const imports = useAtlas(s => region != null ? s.snap!.arrivals[region] : null);
  const prices = useAtlas(s => region != null ? s.snap!.cpi[region] : null);
  const pending = shot === 'approach';
  return <section className="station" aria-label="Intervention view">
    <div className="station-map">
      <Locator lon={at.lon} lat={at.lat}/>
      <span>{Math.abs(at.lat).toFixed(2)}°{at.lat < 0 ? 'S' : 'N'}　{Math.abs(at.lon).toFixed(2)}°{at.lon < 0 ? 'W' : 'E'}</span>
    </div>
    <div className="station-title">
      <span>{pending ? 'Approaching' : area != null ? 'Blockade' : event.severity === 1 ? 'Closed' : 'Restricted'} · Simulation</span>
      <strong>{name}</strong>
    </div>
    {passage != null ? <PassageData gate={passage}/> : region != null && <div className="regional">
      {world.areas[region].name} vs normal
      <div>Imports <b>{fmt.pct(imports!)}</b></div><div>Consumer prices <b>{fmt.pct(prices!, 2)}</b></div>
    </div>}
    {map && detour && <VoyageTime detour={detour}/>}
    <div className="perspectives">
      {!pending && (gate || port != null) && <>
        <button aria-pressed={!map} onClick={() => scene.move('gate')} title="Hold the close-up"><Icon name="view"/>{gate ? 'Passage' : 'Port'}</button>
        <button aria-pressed={map} onClick={() => scene.move('map')}><Icon name="world"/>{detour ? 'Routes' : 'Region'}</button>
      </>}
      <button className="return" onClick={overview}><Icon name="back"/>{pending ? 'Cancel closure' : 'Overview'}</button>
    </div>
  </section>;
}

export function FlightDeck() {
  const { scene, sel, world, marks, intro, tray, tool, drawer, review, caption, model, riding, bare, fleet, busy, overlay, observed, marketSource } = useAtlas();
  if (!world) return null;
  if (riding && sel?.kind === 'ship' && !drawer && !overlay && !caption && !tray && !bare) return <Vantage key={sel.id} id={sel.id}/>;
  if (!scene) {
    if (overlay || intro || tray || tool || drawer || riding || bare || caption || model || marks.length || review != null || fleet >= 0) return null;
    const gate = world.net.passages.findIndex(p => marketSource === 'scenario' ? p.id === 'suez' : observedName(p) === observed);
    if (gate < 0) return null;
    const p = world.net.passages[gate], days = p.id === 'suez' ? 90 : 60;
    return <div className="suez visible invite">
      <button className="port-shortcut" title={`Inspect ${p.name} and its ports`}
        onClick={() => {
          select({ kind: 'passage', passage: gate });
          requestAnimationFrame(() => {
            const panel = document.querySelector<HTMLElement>('.inspect-ports');
            panel?.scrollIntoView({ block: 'start' });
            panel?.querySelector('button')?.focus({ preventScroll: true });
          });
        }}><Icon name="ship"/>Ports</button>
      <button className="callout launch" disabled={busy} onClick={() => launchClosure(p.id, days)}
        aria-label={`Simulate closing ${p.name} for ${days} days`}>
        <Icon name="passage"/>
        <span className="launch-place">Simulate closure</span>
        <span className="launch-action"><span>{p.name}</span><em>· {days} days</em><Icon name="arrow"/></span>
      </button>
    </div>;
  }
  if (scene.shot === 'impact' && !busy) return <Destination port={scene.port!} since={scene.since!}/>;
  if (scene.shot === 'arrival' || scene.shot === 'impact') return <button className="suez-stop text" onClick={endStory}>Take control</button>;
  const detour = scene.detour, v = detour?.track.v;
  return <div className="suez visible detour">
    <Station scene={scene}/>
    {scene.shot === 'map' && v && detour && <>
      <Leader vessel={v.id}/>
      <div className="callout course voyage">
        <button className="dismiss" onClick={endStory} aria-label="Hide route comparison"><Icon name="close"/></button>
        <span className="ship-class"><Icon name="ship"/>{world.classes[v.cls]} · Simulation</span>
        <strong>{world.gateways[v.from].name} → {world.gateways[v.to].name}</strong>
        <p role="status"><b>+{detour.extraDays.toFixed(1)} days</b> · +{Math.round(detour.extraKm).toLocaleString('en-US')} km</p>
        <div className="route-key"><i/>New course<i/>Old route</div>
        <div className="voyage-actions">
          <button className="board" onClick={() => ride(v.id, detour)}>Track ship <Icon name="external"/></button>
          <button className="visit" disabled={busy} onClick={visitDestination}
            aria-label={`Skip 21 days and visit ${portTitle(world.gateways[v.to].name)}`}>Visit port<span>Skip 21 days</span></button>
        </div>
      </div>
    </>}
  </div>;
}
