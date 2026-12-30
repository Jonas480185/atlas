import { useMemo, useState } from 'react';
import { fmt } from './charts';
import { deviation, isPair, isStock, measures } from './impact';
import { dailyImports, formatGap, importGap } from './imports';
import { marketTitle } from './market-analysis';
import { inspectMarket } from './MarketChart';
import { openWorld, sample, select, setLayer, showOverlay, useAtlas, type Indicator } from './store';
import { Icon } from './Symbols';

const series: Indicator[] = ['us500', 'de40', 'eurUsd', 'box', 'cpi', 'arrivals', 'energy', 'usdJpy', 'gdp'];

export function Tape() {
  const snap = useAtlas(s => s.snap)!;
  const point = useMemo(() => sample(snap), [snap]);
  const indicator = useAtlas(s => s.indicator);
  const archive = useAtlas(s => s.marketSource !== 'scenario' && (s.marketSource === 'traffic' || !s.marks.length));
  return <div className="tape" role="group" aria-label="Model indicators">
    <div><i />Simulation <b>D{Math.floor(snap.day)}</b></div>
    {series.map(key => {
      const v = point[key];
      const m = measures[key];
      return <button key={key} className={deviation(key, v)} aria-pressed={!archive && indicator === key}
        title={`${m.name} · ${m.description}`} onClick={() => inspectMarket(key)}>
        <span>{isStock(key) || isPair(key) ? marketTitle(key) : m.short}</span>
        <b>{m.format(v)}</b>{(isStock(key) || isPair(key)) && <small>{fmt.pct(v, 2)}</small>}
      </button>;
    })}
  </div>;
}

export function Exposure() {
  const w = useAtlas(s => s.world)!;
  const snap = useAtlas(s => s.snap)!;
  const active = useAtlas(s => s.marks.some(m => m.start <= s.snap!.day));
  const [basis, setBasis] = useState<boolean | null>(null);
  const baseline = !active || basis === true;
  const normal = dailyImports(w);
  const base = normal.reduce((acc, n) => acc + n, 0);
  const gap = importGap(w, snap);
  const rows = useMemo(() => w.areas.map((area, i) => ({
    area, i, value: baseline ? normal[i] : importGap(w, snap, i),
  })).filter(r => r.area.id !== 'ROW' && !r.area.id.startsWith('X') && Math.abs(r.value) >= .5)
    .sort((u, v) => Math.abs(v.value) - Math.abs(u.value)).slice(0, 6), [normal, w, snap, baseline]);
  const top = Math.abs(rows[0]?.value || 1);
  const clock = `Model day ${Math.floor(snap.day)}`;
  return <section className="exposure" aria-label="Goods imports">
    <div className="module-head">
      <button onClick={openWorld} title="Open world figures">Goods imports <Icon name="external"/></button>
      {active && <button className="basis" onClick={() => setBasis(!baseline)}>{baseline ? 'Show gap' : 'Baseline'}</button>}
    </div>
    <div className="flow-value">
      <strong className={baseline || Math.abs(gap) < .5 ? '' : gap < 0 ? 'negative' : 'positive'}>{baseline ? formatGap(base).replace('+', '') : formatGap(gap)}</strong>
      <span>{baseline ? 'per day' : 'vs normal'}</span>
    </div>
    <p>{baseline ? '2023 daily average · All modes' : `${clock} · Daily clearance gap`}</p>
    <div className="flow-head"><span>{baseline ? 'Largest importers' : 'Largest gaps'}</span><span>USD</span></div>
    {rows.map(({ area, value, i }) => <button key={i} className="import-row" title={`${area.name} · ${baseline ? 'Inspect model imports' : fmt.pct(snap.arrivals[i]) + ' vs normal'}`}
      onClick={() => {setLayer('imports'); select({kind: 'area', area: i, iso: area.id, name: area.name});}}>
      <span>{area.name}</span>
      <i className={baseline ? '' : value < 0 ? 'negative' : 'positive'} style={{ width: Math.abs(value) / top * 100 + '%' }} />
      <b className={baseline ? '' : value < 0 ? 'negative' : 'positive'}>{baseline ? formatGap(value).replace('+','') : formatGap(value)}</b>
    </button>)}
    {!rows.length && <p className="no-gap">No national gap above $0.5M on this day.</p>}
    <button className="flow-source" onClick={() => useAtlas.setState({ model: true })}>Atlas model · OECD ICIO 2023 <Icon name="about"/></button>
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
