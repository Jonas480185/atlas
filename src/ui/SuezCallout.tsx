import { useEffect, useRef } from 'react';
import { ActionIcon, Icon } from './Symbols';
import { fmt } from './charts';
import { portTitle } from './interventions';
import { shortView } from './layout';
import { closeSuez, visitDestination } from './suez';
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

/** Project a leader onto the gate or ship without running React at frame rate. */
export function SuezCallout() {
  const { suez, snap, world, marks, lanes, intro, tray, tool, drawer, review, caption, model, riding, bare, fleet, busy } = useAtlas();
  const root = useRef<HTMLDivElement>(null), link = useRef<SVGPathElement>(null), target = useRef<SVGGElement>(null);
  const vessel = suez?.detour?.track.v;
  const panel = useAtlas(s => s.overlay);
  const suezSelected = useAtlas(s => s.observed === 'Suez Canal' || s.marketSource === 'scenario');
  const invite = suezSelected && !panel && !suez && !intro && !tray && !tool && !drawer && !riding && !bare && !caption && !model && !marks.length && review == null && fleet < 0;
  const gate = world!.net.passages.findIndex(p => p.id === 'suez');
  useEffect(() => {
    const g = getGlobe(), el = root.current, line = link.current, pin = target.current;
    if (!g || !el || !line || !pin) return;
    const at = g.marks.gates[gate];
    let startX = 0, startY = 0;
    const measure = () => {
      const box = el.querySelector<HTMLElement>('.callout')!.getBoundingClientRect();
      startX = invite ? box.right : box.left;
      startY = box.y + box.height * 0.5;
    };
    const draw = () => {
      const p = vessel ? g.shipScreen(vessel.id) : g.screen(at.lon, at.lat);
      const short = shortView(), small = innerWidth < 860 && !short;
      const visible = !!p && p.x >= (small ? 24 : 115) && p.x < innerWidth - 14
        && p.y > (short ? 54 : small ? 125 : 82) && p.y < innerHeight - (short ? 75 : small ? 142 : 84);
      const show = visible && (!invite || (g.ctl.cur.dist >= 2.8 && (small || p!.x > startX + 14)));
      el.classList.toggle('visible', show || !invite || g.ctl.cur.dist >= 2.8);
      if (!show || !p) { line.setAttribute('d', ''); pin.style.visibility = 'hidden'; return; }
      const x = Math.round(p.x), y = Math.round(p.y);
      pin.style.visibility = '';
      pin.setAttribute('transform', `translate(${x} ${y})`);
      const elbow = Math.max(12, Math.min(84, Math.abs(x - startX) * .5));
      line.setAttribute('d', small ? '' : `M${startX} ${startY}H${invite ? x - elbow : startX - elbow}L${x} ${y}`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el.querySelector('.callout')!);
    measure(); draw(); g.overlays.add(draw);
    addEventListener('resize', measure);
    return () => { g.overlays.delete(draw); observer.disconnect(); removeEventListener('resize', measure); };
  }, [invite, gate, vessel, suez?.shot]);

  if (!invite && !suez) return null;
  if (suez?.shot === 'impact' && !busy) return <Destination port={suez.port} since={suez.since} />;
  if (suez && suez.shot !== 'map') return <button className="suez-stop text" onClick={endStory}>{suez.shot === 'approach' ? 'Cancel closure' : 'Take control'}</button>;
  const lane = lanes.find(l => l.name === 'Shanghai to Rotterdam');
  return (
    <div className={`suez ${invite ? 'invite' : 'detour'}`} ref={root}>
      <svg className="leader" aria-hidden="true">
        <path ref={link} />
        <g ref={target}><circle r="13" /><circle r="9" /></g>
      </svg>
      {invite ? <button className="callout launch" onClick={closeSuez}>
        <ActionIcon kind="passage" />
        <span>Model Suez closure</span><em>90 days</em><Icon name="arrow" />
      </button> : <div className="callout course">
        <button className="dismiss" onClick={endStory} aria-label="Hide route comparison"><Icon name="close" /></button>
        {vessel && suez?.detour ? <>
          <strong>{world!.gateways[vessel.from].name} → {world!.gateways[vessel.to].name}</strong>
          <p role="status"><b>+{suez.detour.extraDays.toFixed(1)} days</b> via the Cape <span>· Simulation</span></p>
          <div className="route-key"><i />New course<i />Old route</div>
          <div className="voyage-actions">
            <button className="board" onClick={() => ride(vessel.id, suez.detour)}>Ride along <Icon name="external" /></button>
            <button className="visit" disabled={busy} onClick={visitDestination}
              aria-label={`Skip 21 days and visit ${portTitle(world!.gateways[vessel.to].name)}`}>Visit port<span>Skip 21 days</span></button>
          </div>
        </> : <>
          <strong>Suez Canal closed</strong>
          <p role="status">{lane && lane.days > lane.days0 && lane.blocked === 0 ? `Shanghai to Rotterdam takes ${(lane.days - lane.days0).toFixed(1)} extra days.` : `${snap!.passMt[gate].toFixed(1)} million tonnes per day through Suez.`}</p>
        </>}
      </div>}
    </div>
  );
}
