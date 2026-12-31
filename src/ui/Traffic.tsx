import { memo, useMemo, useRef, useState, type PointerEvent } from 'react';
import { fmt } from './charts';
import { monthLabel, monthly, observedName, ratio } from './terminal';
import { getGlobe, observePassage, showOverlay, useAtlas } from './store';
import { Icon } from './Symbols';

function change(v: number | null) {
  return <span className={v == null || v === 1 ? 'flat' : v > 1 ? 'relief' : 'adverse'}>{v == null ? '—' : fmt.pct(v)}</span>;
}

type SortKey = 'name' | 'volume' | 'year';
type Location = ReturnType<typeof monthly>['locations'][number];

function rank(locations: Location[], month: number, key: SortKey, direction: number) {
  const reading = (row: Location) => key === 'volume' ? row.values[month] : ratio(row.values[month], row.values[month - 12]);
  return [...locations].sort((a, b) => {
    if (key === 'name') return direction * a.name.localeCompare(b.name, 'en');
    const x = reading(a), y = reading(b);
    // Keep unavailable year-on-year comparisons below measured changes in either order.
    return x == null || y == null ? Number(x == null) - Number(y == null) : direction * (x - y);
  });
}

export const Traffic = memo(function Traffic({ expanded, close }: { expanded: boolean; close: () => void }) {
  const w = useAtlas(s => s.world)!;
  const { dates, locations } = useMemo(() => monthly(w.portwatch), [w]);
  const name = useAtlas(s => s.observed), other = useAtlas(s => s.comparison);
  const canLocate = useAtlas(s => !s.riding && !s.scene);
  const [length, setLength] = useState(0);
  const [pin, setPin] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const first = length ? Math.max(dates.length - length, 0) : 0, last = dates.length - 1;
  const i = pin ?? hover ?? last;
  const label = monthLabel(dates[i]);
  const gate = w.net.passages.find(p => observedName(p) === name);
  const lookup = (s: string) => locations.find(row => row.name === s)?.values;
  const data = lookup(name)!, peer = lookup(other);
  const selected = data[i], annual = ratio(selected, data[i - 12]);
  const max = Math.max(1, ...data.slice(first), ...(peer?.slice(first) ?? []));
  const step = max > 160 ? 10 : max > 50 ? 5 : 1;
  const top = 4 * step * Math.ceil(max / (step * 4));
  const X = (idx: number) => 100 * (idx - first) / (last - first);
  const Y = (v: number) => 100 - 100 * v / top;
  const line = (values: number[]) => values.slice(first).map((v, j) => `${j ? 'L' : 'M'}${X(j + first).toFixed(2)} ${Y(v).toFixed(2)}`).join('');
  const position = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.max(first, Math.min(last, first + Math.round((last - first) * (e.clientX - rect.left) / rect.width)));
  };
  const [{ key, direction }, sort] = useState<{ key: SortKey; direction: number }>({ key: 'volume', direction: -1 });
  const list = useRef<HTMLDivElement>(null);
  const sorted = useMemo(() => rank(locations, i, key, direction), [locations, i, key, direction]);
  const column = (field: SortKey, text: string) => {
    const active = field === key;
    const next = active ? -direction : field === 'name' ? 1 : -1;
    return <button aria-pressed={active} title={`Sort by ${text} · ${next > 0 ? 'ascending' : 'descending'}`}
      aria-label={`${text}${active ? direction > 0 ? ', ascending' : ', descending' : ''}. Sort ${next > 0 ? 'ascending' : 'descending'}`}
      onClick={() => { sort({ key: field, direction: next }); if (list.current) list.current.scrollTop = 0; }}>
      {text}{active && <i aria-hidden="true">{direction > 0 ? '↑' : '↓'}</i>}
    </button>;
  };
  // The spread runs on the same month axis as the two levels. Keep zero
  // centred and reveal the largest absolute divergence in this window only.
  const spread = useMemo(() => {
    if (!peer) return null;
    const values = data.slice(first).map((v, k) => v - peer[first + k]);
    const peak = values.reduce((best, v, k) => Math.abs(v) > Math.abs(values[best]) ? k : best, 0);
    const max = Math.abs(values[peak]);
    const bars = (positive: boolean) => values.map((v, k) => v === 0 || (v > 0) !== positive ? ''
      : `M${k} 0v${(-v / max).toFixed(3)}`).join('');
    return { high: bars(true), low: bars(false), widest: first + peak, max, values };
  }, [data, peer, first]);
  const gap = spread?.values[i - first] ?? 0;
  const signed = Math.abs(gap) < .05 ? '0.0' : (gap > 0 ? '+' : '−') + Math.abs(gap).toFixed(1);
  const options = locations.map(row => <option key={row.name}>{row.name}</option>);
  return <>
    <div className="traffic-chart">
      <div className="periods">
        <b>{pin != null && <Icon name="pin"/>}{pin == null ? label : `Pinned · ${label}`}</b>
        {[12, 36, 0].map(n => <button key={n} aria-pressed={length === n} onClick={() => {
          setLength(n); setPin(null); setHover(null);
        }}>{n ? n / 12 + 'Y' : 'All'}</button>)}
        <button className="desk-expand" aria-label={expanded ? 'Collapse traffic' : 'Expand traffic'} onClick={expanded ? close : () => {
          showOverlay('market'); useAtlas.setState({ marketSource: 'traffic' });
        }}><Icon name={expanded ? 'close' : 'expand'} /></button>
      </div>
      <div className="series-unit"><span>Observed passages</span><span>Transits/day</span><span title="Same month a year ago">YoY</span></div>
      <div className="transit-reading archive-heading">
        <label><b>{name}</b><Icon name="down" />
          <select aria-label="Observed passage" value={name} onChange={e => observePassage(e.target.value)}>{options}</select>
        </label>
        <strong>{selected.toFixed(1)}</strong>{change(annual)}
      </div>
      <div className="transit-reading archive-peer">
        <label><b>{other || 'Compare'}</b><Icon name="down" />
          <select aria-label="Compare passage" value={other} onChange={e => useAtlas.setState({ comparison: e.target.value })}>
            <option value="">No comparison</option>{options.filter(o => o.key !== name)}
          </select>
        </label>
        {peer && <><strong>{peer[i].toFixed(1)}</strong>{change(ratio(peer[i], peer[i - 12]))}</>}
      </div>
      <figure aria-label={`Monthly average daily transits at ${name}${peer ? ' and ' + other : ''}`}>
        <div className="traffic-plot" role="slider" aria-label="Monthly vessel transits" tabIndex={0} aria-valuemin={first}
          aria-valuemax={last} aria-valuenow={i} aria-valuetext={`${label}, ${name} ${selected} a day${peer ? ', ' + other + ' ' + peer[i] + ', difference ' + signed : ''}`}
          onPointerDown={e => { if (!e.isPrimary || e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setPin(position(e)); setHover(null); }}
          onPointerMove={e => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) setPin(position(e));
            else if (e.pointerType === 'mouse') setHover(position(e));
          }} onPointerLeave={() => setHover(null)}
          onKeyDown={e => {
            if (e.key === 'Escape' && pin != null) { e.stopPropagation(); setPin(null); setHover(null); return; }
            const by = e.shiftKey ? 12 : 1;
            const key = e.key;
            const j = key === 'Home' ? first : key === 'End' ? last : key === 'ArrowLeft' || key === 'ArrowDown' ? i - by
              : key === 'ArrowRight' || key === 'ArrowUp' ? i + by : null;
            if (j != null) { e.preventDefault(); setHover(null); setPin(Math.max(first, Math.min(last, j))); }
          }}>
          <div className="traffic-levels">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id="transit-wash" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".17"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/>
              </linearGradient></defs>
              <path className="guides" d="M0 0H100M0 25H100M0 50H100M0 75H100M0 100H100M25 0V100M50 0V100M75 0V100" />
              <path fill="url(#transit-wash)" d={line(data) + 'V100H0Z'} />
              {peer && <path className="peer" d={line(peer)} />}
              <path className="curve" d={line(data)} />
              {(pin != null || hover != null) && <path className="probe" d={`M${X(i)} 0V100M0 ${Y(selected)}H100`} />}
            </svg>
            {pin != null && <div className="beyond" style={{ left: X(i) + '%' }} />}
            <i className="cursor" style={{ left: X(i) + '%', top: Y(selected) + '%' }} />
            {peer && <i className="cursor peer" style={{ left: X(i) + '%', top: Y(peer[i]) + '%' }} />}
            <div className="plot-scale" aria-hidden="true">{[4,3,2,1,0].map(n => <span key={n}>{top * n / 4}</span>)}</div>
          </div>
          {spread && <div className="gap-plot" aria-hidden="true" title={`Daily transits · ${name} minus ${other}`}>
            <svg viewBox={`0 -1 ${last - first} 2`} preserveAspectRatio="none">
              <path d={spread.high} stroke="var(--chart)" strokeWidth=".76" fill="none" />
              <path d={spread.low} stroke="var(--gold)" strokeWidth=".76" fill="none" />
            </svg>
            {pin != null && <div className="beyond" style={{ left: X(i) + '%' }} />}
            {(pin != null || hover != null) && <i style={{ left: X(i) + '%' }}/>}
            <span>0</span>
          </div>}
        </div>
        <figcaption className="archive-axis"><span>{monthLabel(dates[first])}</span>
          {pin == null ? <span>{monthLabel(dates[Math.round((first + last) / 2)])}</span> : <button onClick={() => {setPin(null); setHover(null);}}>Latest</button>}
          <span>{monthLabel(dates[last])}</span>
        </figcaption>
      </figure>
      {spread && <div className="passage-gap" title={`Daily transits · ${name} minus ${other}`}>
        <span>Daily gap <b style={{color: gap < 0 ? 'var(--gold)' : gap > 0 ? 'var(--chart)' : undefined}}>{signed}</b></span>
        <button aria-pressed={pin === spread.widest} onClick={() => { setPin(spread.widest); setHover(null); }}
          title={`Largest gap in this period · ${spread.max.toFixed(1)} transits per day`}>
          Widest · {monthLabel(dates[spread.widest])}<Icon name="history" />
        </button>
      </div>}
      <div className="archive-source">
        <a href="https://portwatch.imf.org/" target="_blank" rel="noreferrer">IMF PortWatch <Icon name="external" /></a>
        <span>Monthly mean</span>
        {gate && canLocate && <button onClick={() => {
          const g = getGlobe();
          if (!g) return;
          close();
          g.ctl.drift = false;
          g.ctl.fly({ lon: gate.lon, lat: gate.lat, dist: 1.65 }, 1.6);
        }}><Icon name="cross"/>Locate</button>}
      </div>
      {expanded && <>
        <div className="observed-range" aria-label="Monthly extremes in the selected window">
          {(['Low', 'High'] as const).map(label => {
            const value = (label === 'Low' ? Math.min : Math.max)(...data.slice(first));
            const j = data.indexOf(value, first);
            return <button key={label} aria-pressed={pin === j} onClick={() => { setPin(j); setHover(null); }}>
              {label} <b>{value.toFixed(1)}</b><span>{monthLabel(dates[j])}</span><Icon name="history" />
            </button>;
          })}
        </div>
        <p className="measure-info">IMF PortWatch estimates daily vessel transits from ship tracking signals. Each point is a monthly average. YoY compares the same month one year earlier.</p>
        <p className="measure-info">{peer && <>Bars show {name} minus {other} in transits per day. </>}Select a month to rank {locations.length} passages. The globe follows simulation time.</p>
      </>}
    </div>
    <div className="archive-list">
      <div className="list-head">{column('name', 'Passage')}<span>{label}</span>{column('volume', 'Daily')}{column('year', 'YoY')}</div>
      <div className="quotes" ref={list}>
        {sorted.map(row => {
          const values = row.values.slice(first, i + 1);
          const hi = Math.max(...values), lo = Math.min(...values);
          return <button key={row.name} className="archive-row" data-peer={other === row.name || undefined} aria-pressed={name === row.name} onClick={e => {
            observePassage(row.name);
            const panel = e.currentTarget.closest('.markets')!;
            panel.scrollTop = 0;
            if (e.detail === 0) panel.querySelector<HTMLElement>('.traffic-plot')?.focus({ preventScroll: true });
          }}>
            <span>{row.name}</span>
            <svg viewBox="0 0 80 22" preserveAspectRatio="none" aria-hidden="true">
              {values.length === 1 && <circle cx="0" cy="11" r="1.8" fill="currentColor" />}
              <path d={values.map((v, j) => `${j ? 'L' : 'M'}${(80 * j / Math.max(1, values.length - 1)).toFixed(1)} ${(2 + 18 * (hi-v) / (hi-lo || 1)).toFixed(1)}`).join('')} />
            </svg>
            <b>{row.values[i].toFixed(1)}</b>{change(ratio(row.values[i], row.values[i - 12]))}
          </button>;
        })}
      </div>
    </div>
  </>;
});
