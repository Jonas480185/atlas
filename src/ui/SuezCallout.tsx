import { useEffect, useRef } from 'react';
import { fmt } from './charts';
import { closeSuez, visitDestination } from './suez';
import { endStory, getGlobe, ride, select, useAtlas } from './store';
import './suez.css';

function Destination({ port }: { port: number }) {
  const { snap, world } = useAtlas();
  if (!world || !snap) return null;
  const { area, name } = world.gateways[port], region = world.areas[area], sector = snap.coverSector[area];
  return <div className="suez visible detour at-port">
    <div className="callout course">
      <button className="dismiss" onClick={endStory} aria-label="Hide destination figures">×</button>
      <small>Simulation · Day {Math.floor(snap.day)}</small>
      <strong>Port of {name}</strong>
      <p>{region.name} vs normal</p>
      <dl>
        <dt>Imports today</dt><dd>{fmt.pct(snap.arrivals[area])}</dd>
        {sector >= 0 && <><dt>{world.sectors[sector]} stocks</dt><dd>{fmt.pct(snap.cover[area])}</dd></>}
        <dt>Output</dt><dd>{fmt.pct(snap.gdp[area], 2)}</dd>
      </dl>
      <button className="explore" onClick={() => select({ kind: 'area', area, iso: region.id, name: region.name })}>View industries ↗</button>
    </div>
  </div>;
}

/** Project a leader onto the gate or ship without running React at frame rate. */
export function SuezCallout() {
  const { suez, snap, world, marks, lanes, intro, tray, tool, drawer, review, caption, model, riding, bare, fleet, busy } = useAtlas();
  const root = useRef<HTMLDivElement>(null), link = useRef<SVGPathElement>(null), target = useRef<SVGGElement>(null);
  const vessel = suez?.detour?.track.v;
  const invite = !suez && !intro && !tray && !tool && !drawer && !riding && !bare && !caption && !model && !marks.length && review == null && fleet < 0;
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
      const small = innerWidth < 860;
      const visible = !!p && p.x >= (small ? 24 : 115) && p.x < innerWidth - 14 && p.y > (small ? 125 : 82) && p.y < innerHeight - (small ? 142 : 84);
      const show = visible && (!invite || (g.ctl.cur.dist >= 2.8 && (small || p!.x > startX + 32)));
      el.classList.toggle('visible', show || !invite);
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
  if (suez?.shot === 'impact' && !busy) return <Destination port={suez.port} />;
  if (suez && suez.shot !== 'map') return <button className="suez-stop text" onClick={endStory}>{suez.shot === 'approach' ? 'Cancel closure' : 'Take control'}</button>;
  const lane = lanes.find(l => l.name === 'Shanghai to Rotterdam');
  return (
    <div className={`suez ${invite ? 'invite' : 'detour'}`} ref={root}>
      <svg className="leader" aria-hidden="true">
        <path ref={link} />
        <g ref={target}><circle r="13" /><circle r="9" /></g>
      </svg>
      {invite ? <button className="callout launch" onClick={closeSuez}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3c4 4 4 14 0 18M19 3c-4 4-4 14 0 18M4 12h16M8 9l-3 3 3 3m8-6 3 3-3 3" /></svg>
        <span>Close Suez</span><em>90 days</em>
      </button> : <div className="callout course">
        <button className="dismiss" onClick={endStory} aria-label="Hide route comparison">×</button>
        {vessel && suez?.detour ? <>
          <small>Simulated voyage</small>
          <strong>{world!.gateways[vessel.from].name} → {world!.gateways[vessel.to].name}</strong>
          <p role="status"><b>+{suez.detour.extraDays.toFixed(1)} days</b> via the Cape</p>
          <div className="route-key"><i />New course<i />Via Suez</div>
          <div className="voyage-actions">
            <button className="board" onClick={() => ride(vessel.id, suez.detour)}>Ride along <span aria-hidden="true">↗</span></button>
            <button className="visit" disabled={busy} onClick={visitDestination}
              aria-label={`Skip 21 days and visit the port of ${world!.gateways[vessel.to].name}`}>Visit port<span>Skip 21 days</span></button>
          </div>
        </> : <>
          <strong>Suez Canal closed</strong>
          <p role="status">{lane && lane.days > lane.days0 && lane.blocked === 0 ? `Shanghai to Rotterdam takes ${(lane.days - lane.days0).toFixed(1)} extra days.` : `${snap!.passMt[gate].toFixed(1)} million tonnes per day through Suez.`}</p>
        </>}
      </div>}
    </div>
  );
}
