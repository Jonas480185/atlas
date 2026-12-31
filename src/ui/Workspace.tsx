import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from './charts';
import { deviation, isPair, isStock, measures } from './impact';
import { dailyImports, formatGap, importGap } from './imports';
import { marketTitle } from './market-analysis';
import { inspectMarket } from './MarketChart';
import { getGlobe, openWorld, sample, select, setCartography, setLayer, SIGHTS, showOverlay, useAtlas, type Indicator } from './store';
import { observedName } from './terminal';
import { Icon } from './Symbols';
import { Locator } from './Locator';
import { PortRanking } from './PortRanking';
import type { PortLink } from '../sim/destinations';

const series: Indicator[] = ['us500', 'de40', 'eurUsd', 'usdJpy', 'box', 'cpi', 'arrivals', 'energy', 'gdp'];

export function Tape() {
  const snap = useAtlas(s => s.snap)!;
  const point = useMemo(() => sample(snap), [snap]);
  const indicator = useAtlas(s => s.indicator);
  const archive = useAtlas(s => s.marketSource !== 'scenario' && (s.marketSource === 'traffic' || !s.marks.length));
  return <div className="tape" role="group" aria-label="Model indicators">
    <div><Icon name="pulse"/>Simulation <b>D{Math.floor(snap.day)}</b></div>
    {series.map(key => {
      const v = point[key];
      const m = measures[key];
      return <button key={key} className={deviation(key, v)} aria-pressed={!archive && indicator === key}
        title={`${m.name} · ${m.description}`} onClick={() => inspectMarket(key)}>
        <span>{isStock(key) || isPair(key) ? marketTitle(key) : m.short}</span>
        <b>{m.format(v)}</b>{(isStock(key) || isPair(key)) && <small>{Math.abs(v - 1) >= .00005 && <i className={v < 1 ? 'fall' : 'rise'}/>}{fmt.pct(v, 2)}</small>}
      </button>;
    })}
  </div>;
}

export function Context() {
  const last = useAtlas(s => {
    if (s.snap!.events.length) return null;
    for (let i = s.marks.length - 1; i >= 0; i--)
      if (s.marks[i].start <= s.snap!.day) return s.marks[i];
    return null;
  });
  if (last) return <button className="origin-tag" onClick={() => showOverlay('log')}>Last event <b>{last.label}</b></button>;
  return <span className="origin-tag">Baseline <b>2023</b></span>;
}

export function Exposure() {
  const available = useAtlas(s => s.sel?.kind === 'passage' ? s.sel.passage
    : s.marketSource === 'traffic' || (!s.marks.length && s.marketSource !== 'scenario')
      ? s.world!.net.passages.findIndex(p => observedName(p) === s.observed) : -1);
  const [global, setGlobal] = useState(false);
  const selection = useAtlas(s => s.sel?.kind === 'passage');
  useEffect(() => { if (selection || available < 0) setGlobal(false); }, [selection, available]);
  if (!global && available >= 0) return <Ports key={available} gate={available} onWorld={() => setGlobal(true)}/>;
  return <Goods onPorts={available >= 0 ? () => setGlobal(false) : undefined}/>;
}

function Ports({ gate, onWorld }: { gate: number; onWorld: () => void }) {
  const world = useAtlas(s => s.world)!;
  const { count, total } = useAtlas(s => s.destinations[gate]);
  const place = world.net.passages[gate];
  const [detail, preview] = useState<PortLink | null>(null);
  const target = detail ? world.gateways[detail.port] : place;
  return <section className="exposure ports" aria-label="Baseline port links">
    <div className="module-head">
      <button onClick={() => select({kind: 'passage', passage: gate})} title={place.name}><span>{place.name}</span><Icon name="external"/></button>
      <button className="basis" onClick={onWorld} title="Switch to global goods imports">Global<Icon name="world"/></button>
    </div>
    <button className="inset-map" title="Inspect this passage" onClick={() => select({kind: 'passage', passage: gate})}>
      <Locator lon={target.lon} lat={target.lat}/>
      {detail
        ? <span className="port-detail"><b>{target.name}</b> {Math.round(detail.tonnes / 365).toLocaleString('en-US')} t/day via {place.name}</span>
        : <span>{Math.abs(place.lat).toFixed(2)}°{place.lat < 0 ? 'S' : 'N'}　{Math.abs(place.lon).toFixed(2)}°{place.lon < 0 ? 'W' : 'E'}</span>}
    </button>
    <dl className="port-stats">
      <div><dt>Daily cargo</dt><dd>{(total / 365e6).toFixed(2)} <small>Mt</small></dd></div>
      <div><dt>Ports served</dt><dd>{count}</dd></div>
    </dl>
    <PortRanking gate={gate} preview={preview}/>
  </section>;
}

function Goods({ onPorts }: { onPorts?: () => void }) {
  const w = useAtlas(s => s.world)!;
  const snap = useAtlas(s => s.snap)!;
  const active = useAtlas(s => s.marks.some(m => m.start <= s.snap!.day));
  const [fixedBaseline, setBasis] = useState(false);
  const baseline = !active || fixedBaseline;
  const normal = dailyImports(w);
  const base = normal.reduce((acc, n) => acc + n, 0);
  const gap = importGap(w, snap);
  const rows = useMemo(() => w.areas.map((area, i) => ({
    area, i, value: baseline ? normal[i] : importGap(w, snap, i),
  })).filter(r => r.area.id !== 'ROW' && !r.area.id.startsWith('X') && Math.abs(r.value) >= .5)
    .sort((u, v) => Math.abs(v.value) - Math.abs(u.value)).slice(0, 6), [normal, w, snap, baseline]);
  const top = Math.abs(rows[0]?.value || 1);
  const clock = `Day ${Math.floor(snap.day)}`;
  return <section className="exposure" aria-label="Goods imports">
    <div className="module-head">
      <button onClick={openWorld} title="Open world figures">Goods imports <Icon name="external"/></button>
      {onPorts && <button className="basis" onClick={onPorts}>Ports</button>}
      {active && <button className="basis" onClick={() => setBasis(!baseline)}>{baseline ? 'Show gap' : 'Baseline'}</button>}
    </div>
    <div className="flow-value">
      <strong className={baseline || Math.abs(gap) < .5 ? '' : gap < 0 ? 'negative' : 'positive'}>{baseline ? formatGap(base).replace('+', '') : formatGap(gap)}</strong>
      <span>{baseline ? 'per day' : 'vs normal'}</span>
    </div>
    <p>{baseline ? '2023 daily average · All modes' : `${clock} · Clearance gap`}</p>
    <div className="flow-head"><span>{baseline ? 'Largest importers' : 'Largest gaps'}</span><span>USD</span></div>
    {rows.map(({ area, value, i }) => <button key={i} className="import-row" title={`${area.name} · ${baseline ? 'Inspect model imports' : fmt.pct(snap.arrivals[i]) + ' vs normal'}`}
      onClick={() => {setLayer('imports'); select({kind: 'area', area: i, iso: area.id, name: area.name});}}>
      <span><em aria-hidden="true">{area.id}</em>{area.name}</span>
      <i className={baseline ? '' : value < 0 ? 'negative' : 'positive'}>
        <u style={{ width: Math.abs(value) / top * (baseline ? 100 : 50) + '%' }} />
      </i>
      <b className={baseline ? '' : value < 0 ? 'negative' : 'positive'}>{baseline ? formatGap(value).replace('+','') : formatGap(value)}</b>
    </button>)}
    {!rows.length && <p className="no-gap">No national gap above $0.5M on this day.</p>}
    <button className="flow-source" onClick={() => useAtlas.setState({ model: true })}>OECD ICIO · 2023 <Icon name="about"/></button>
  </section>;
}

export function Legend() {
  const layer = useAtlas(s => s.layer), fleet = useAtlas(s => s.fleet), span = useAtlas(s => s.span);
  const label = { output: 'Output', imports: 'Imports', prices: 'Prices', stocks: 'Inventory', none: 'Map' }[layer];
  if (layer === 'none' && fleet < 0) return null;
  const limit = Number((span * 100).toFixed(1)) + '%';
  return <button className="map-scale" onClick={() => showOverlay('layers')} title="Change map layers and vessel filters">
    <b>{label}</b>
    {layer !== 'none' && <>{layer === 'stocks' ? '0%' : (layer === 'prices' ? '+' : '−') + limit}
      <i className={layer}/>{layer === 'stocks' ? '100%' : (layer === 'prices' ? '−' : '+') + limit}</>}
    {fleet >= 0 && <span>{['Containers', 'Oil & gas', 'Dry bulk'][fleet]}</span>}
  </button>;
}

function zoom(factor: number) {
  getGlobe()?.ctl.zoomBy(factor);
}

export function MapControls() {
  const mode = useAtlas(s => s.cartography);
  const location = useRef<HTMLSpanElement>(null);
  const style = useRef<HTMLDivElement>(null), navigation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const g = getGlobe(), node = location.current;
    if (!g || !node) return;
    const controls = [style.current!, navigation.current!];
    const measure = () => g.setMapBounds(controls.map(el => el.getBoundingClientRect()));
    const resize = new ResizeObserver(measure);
    controls.forEach(el => resize.observe(el));
    addEventListener('resize', measure);
    let next = 0;
    const update = () => {
      const now = performance.now();
      if (now < next) return;
      next = now + 200;
      const { lat, lon } = g.ctl.cur;
      const lng = ((lon % 360 + 540) % 360) - 180;
      const text = `${Math.abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'}   ${Math.abs(lng).toFixed(1)}°${lng < 0 ? 'W' : 'E'}`;
      if (text !== node.textContent) node.textContent = text;
    };
    g.overlays.add(update);
    return () => {
      g.overlays.delete(update);
      removeEventListener('resize', measure);
      resize.disconnect();
      g.setMapBounds([]);
    };
  }, []);
  return <>
    <div ref={style} role="group" aria-label="Map style" className="map-style">
      <button aria-pressed={mode === 'atlas'} onClick={() => setCartography('atlas')}><Icon name="world"/>Relief</button>
      <button aria-pressed={mode === 'satellite'} onClick={() => setCartography('satellite')}><Icon name="satellite"/>Satellite</button>
    </div>
    <div ref={navigation} role="group" aria-label="Globe navigation" className="map-nav">
      <span ref={location} title="Camera target" />
      <button title="Zoom out" aria-label="Zoom out" onClick={() => zoom(1.4)}><Icon name="minus"/></button>
      <button title="Zoom in" aria-label="Zoom in" onClick={() => zoom(1 / 1.4)}><Icon name="plus"/></button>
      <button title="Global overview" aria-label="Global overview" onClick={() => SIGHTS[0].go()}><Icon name="cross"/></button>
    </div>
  </>;
}
