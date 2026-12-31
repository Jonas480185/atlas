import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from './charts';
import { deviation, isPair, isStock, measures } from './impact';
import { dailyImports, formatGap, importGap } from './imports';
import { marketTitle } from './market-analysis';
import { inspectMarket } from './MarketChart';
import { getGlobe, openWorld, sample, select, setCartography, setLayer, SIGHTS, showOverlay, useAtlas, type Indicator } from './store';
import { observedName } from './terminal';
import { Icon } from './Symbols';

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

// Regional indicator pairs use ISO 3166-1 alpha-2, while the model uses alpha-3.
const countries = new Map(`AGOAO AREAE ARGAR AUSAU AUTAT BELBE BGDBD BGRBG BLRBY BRABR BRNBN CANCA CHECH CHLCL CHNCN
  CIVCI CMRCM CODCD COLCO CRICR CYPCY CZECZ DEUDE DNKDK EGYEG ESPES ESTEE FINFI FRAFR GBRGB GRCGR HKGHK HRVHR
  HUNHU IDNID INDIN IRLIE ISLIS ISRIL ITAIT JORJO JPNJP KAZKZ KENKE KHMKH KORKR LAOLA LTULT LUXLU LVALV MARMA
  MEXMX MLTMT MMRMM MUSMU MYSMY NGANG NLDNL NORNO NZLNZ PAKPK PERPE PHLPH POLPL PRTPT ROURO RUSRU SAUSA SENSN
  SGPSG STPST SVKSK SVNSI SWESE THATH TUNTN TURTR TWNTW UKRUA USAUS VNMVN ZAFZA ZMBZM`
  .split(/\s+/).map(code => [code.slice(0, 3), String.fromCodePoint(...[...code.slice(3)].map(c => 0x1f1e6 + c.charCodeAt(0) - 65))]));

export function Exposure() {
  const available = useAtlas(s => !s.marks.length && s.marketSource !== 'scenario'
    ? s.world!.net.passages.findIndex(p => observedName(p) === s.observed) : -1);
  const [global, setGlobal] = useState(false);
  if (!global && available >= 0) return <Ports key={available} gate={available} onWorld={() => setGlobal(true)}/>;
  return <Goods onPorts={available >= 0 ? () => setGlobal(false) : undefined}/>;
}

function Ports({ gate, onWorld }: { gate: number; onWorld: () => void }) {
  const world = useAtlas(s => s.world)!;
  const { links, total } = useAtlas(s => s.destinations[gate]);
  const enabled = useAtlas(s => !s.intro && !s.scene && !s.riding && !s.sel && !s.bare && !s.drawer &&
    !s.overlay && !s.tray && !s.tool && !s.caption && s.fleet < 0 && s.review == null);
  const [focus, highlight] = useState<number | null>(null);
  const place = world.net.passages[gate];
  useEffect(() => {
    const g = getGlobe(), wide = matchMedia('(min-width: 980px) and (min-height: 641px)');
    if (!g || !enabled) return;
    const update = () => g.showLinks(gate, wide.matches ? links : [], focus);
    wide.addEventListener('change', update);
    update();
    return () => {
      wide.removeEventListener('change', update);
      g.showLinks(gate, [], null);
    };
  }, [links, enabled, gate, focus]);
  return <section className="exposure ports" aria-label="Baseline port links">
    <div className="module-head">
      <button onClick={() => select({kind: 'passage', passage: gate})} title={place.name}><span>{place.name}</span><Icon name="external"/></button>
      <button className="basis" onClick={onWorld} title="Switch to global goods imports">Global</button>
    </div>
    <div className="flow-value"><strong>{(total / 365e6).toFixed(2)}</strong><span>Mt per day</span></div>
    <p>Model baseline · {world.year} cargo</p>
    <div className="flow-head"><span>Top destinations</span><span>Share</span></div>
    {links.map(({ port, tonnes }) => {
      const g = world.gateways[port], share = (100 * tonnes / total).toFixed(1);
      return <button key={port} className="import-row" title={`${g.name} · ${share}% of cargo through ${place.name}. Visit port`}
        onPointerEnter={() => highlight(port)} onPointerLeave={() => highlight(null)}
        onFocus={() => highlight(port)} onBlur={() => highlight(null)}
        onClick={() => { highlight(null); select({kind: 'port', port}); }}>
        <span><em aria-hidden="true">{countries.get(g.iso)}</em>{g.name === 'Mumbai-Jawaharlal Nehru' ? 'Jawaharlal Nehru' : g.name}</span>
        <i><u style={{width: 100 * tonnes / links[0].tonnes + '%'}}/></i>
        <b>{share}%</b>
      </button>;
    })}
    <button className="flow-source" onClick={() => useAtlas.setState({ model: true })}>Arcs link ports directly <Icon name="about"/></button>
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
      <span><em aria-hidden="true">{countries.get(area.id)}</em>{area.name}</span>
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
      <button aria-pressed={mode === 'atlas'} onClick={() => setCartography('atlas')}><Icon name="world"/>Atlas</button>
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
