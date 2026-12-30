import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { fmt } from './charts';
import { deviation, extremes, indicators, measures, movement, nearest, nextMove, type Bulletin, type Move } from './impact';
import { Icon } from './Symbols';
import { getGlobe, lookBack, openWorld, setPlaying, showOverlay, useAtlas, visibleHistory, type Indicator, type Sample } from './store';

export function reviewDay(day: number) {
  if (useAtlas.getState().busy) return;
  setPlaying(false);
  showOverlay(null);
  lookBack(day);
}

export function inspectMarket(indicator: Indicator, marketDay: number | null = null) {
  useAtlas.setState({ indicator, marketDay });
  showOverlay('market');
}

/** Time is horizontal, including the fractional moment of an intervention.
 * Midday observations are not extra days. Values never extrapolate. */
function trace(data: Sample[], key: Indicator, width: number, height: number) {
  const { normal, range } = measures[key];
  const { high, low } = extremes(data, key);
  const bottom = Math.min(normal - range, low[key]);
  const top = Math.max(normal + range, high[key]);
  const first = data[0].day;
  const span = data[data.length - 1].day - first || 1;
  const x = (p: Sample) => ((p.day - first) / span) * width;
  const y = (v: number) => 3 + (top - v) / (top - bottom) * (height - 6);
  const line = data.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(2)} ${y(p[key]).toFixed(2)}`).join('');
  return { line, x, y, base: y(normal), high, low };
}

function Spark({ data, metric }: { data: Sample[]; metric: Indicator }) {
  const { line, x, y, base } = trace(data, metric, 60, 22);
  const end = data[data.length - 1];
  return <svg className="spark" viewBox="-1 0 64 22" aria-hidden="true">
    <path d={`M0 ${base}H60`} strokeDasharray="2 3" opacity=".35" />
    <path d={line} /><circle cx={x(end)} cy={y(end[metric])} r="1.9" fill="currentColor" />
  </svg>;
}

function Chart({ metric, data, expanded, signal }: { metric: Indicator; data: Sample[]; expanded: boolean; signal?: number }) {
  const m = measures[metric], gradient = useId();
  const picked = useAtlas(s => s.marketDay);
  const setPicked = (marketDay: number | null) => useAtlas.setState({ marketDay });
  const [hover, setHover] = useState<number | null>(null);
  const busy = useAtlas(s => s.busy);
  const plot = useMemo(() => trace(data, metric, 260, 74), [data, metric]);
  const { x, y, line, base, low, high } = plot;
  const now = data[data.length - 1];
  useEffect(() => {
    if (picked != null && picked > now.day) setPicked(null);
    if (hover != null && hover > now.day) setHover(null);
  }, [now.day, picked, hover]);
  const selected = picked != null && picked <= now.day ? picked : null;
  const cursor = selected ?? hover;
  const index = cursor == null ? data.length - 1 : nearest(data, cursor);
  const point = data[index], value = point[metric];
  const at = (e: PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    return data[nearest(data, data[0].day + f * (now.day - data[0].day))].day;
  };
  const significant = m.format(high[metric]) !== m.format(low[metric]);
  const trough = m.adverse < 0 ? low[metric] < m.normal : high[metric] <= m.normal;
  const peak = trough ? low : high;
  const highlight = cursor == null && significant && peak !== now;
  const tone = deviation(metric, value);
  return <div className={`chart-detail ${tone}`}>
    <div className="chart-name">
      <button onClick={() => expanded ? showOverlay(null) : inspectMarket(metric)} aria-label={expanded ? 'Collapse chart' : `Inspect ${m.name}`}>
        {m.name}<Icon name={expanded ? 'close' : 'external'} />
      </button>
    </div>
    <div className="quote">
      <strong>{m.format(value)}</strong>
      {signal != null && <i key={signal} className="quote-pulse" aria-hidden="true" />}
      <span>{cursor != null ? `Day ${Math.floor(point.day)}` : metric === 'equity' ? fmt.pct(value, 2) : metric === 'rerouted' ? 'at sea' : 'vs normal'}</span>
    </div>
    <div className="market-chart" role="slider" tabIndex={0} aria-label={`${m.name} history. Use arrows to inspect, Enter to view a day.`}
      aria-valuemin={0} aria-valuemax={data.length - 1} aria-valuenow={index}
      aria-valuetext={`Day ${Math.floor(point.day)}, ${m.format(value)}`}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setPicked(at(e)); setHover(null); }}
      onPointerMove={e => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) setPicked(at(e));
        else if (e.pointerType === 'mouse') setHover(at(e));
      }} onPointerLeave={() => setHover(null)}
      onKeyDown={e => {
        if (e.key === 'Escape' && cursor != null) { e.stopPropagation(); setPicked(null); setHover(null); return; }
        if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); reviewDay(point.day); return; }
        const move = ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : 0;
        if (!move && e.key !== 'Home' && e.key !== 'End') return;
        e.preventDefault(); setHover(null);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? data.length - 1 : index + move * (e.shiftKey ? 10 : 1);
        setPicked(data[Math.min(data.length - 1, Math.max(0, next))].day);
      }}>
      <svg viewBox="0 0 260 74" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={gradient} x1="0" x2="0" y1={m.adverse > 0 ? 0 : 1} y2={m.adverse > 0 ? 1 : 0}>
          <stop stopColor="currentColor" stopOpacity=".4"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/>
        </linearGradient></defs>
        <path className="guides" d="M0 1H260M0 37H260M0 73H260M65 1v72M130 1v72M195 1v72" />
        <path className="normal" d={`M0 ${base}H260`} />
        <path fill={`url(#${gradient})`} d={`${line}V${base}H0Z`} />
        <path className="curve" d={line} />
        {highlight && <circle r="3" cx={x(peak)} cy={y(peak[metric])} fill="currentColor" />}
        {cursor != null && <path className="probe" d={`M${x(point)} 0V74`} />}
      </svg>
      <i className="cursor" style={{ left: `${x(point) / 2.6}%`, top: `${y(value) / .74}%` }} />
    </div>
    <div className="chart-ends"><span>{now.day < 1 ? 'Normal' : `Day ${Math.floor(data[0].day)}`}</span>
      {cursor != null && <b>Day {Math.floor(point.day)}</b>}
      <span>Day {Math.floor(now.day)}</span></div>
    {selected != null ?
      <div className="chart-jump"><button disabled={busy} onClick={() => reviewDay(point.day)}><Icon name="history" />View day {Math.floor(point.day)}</button>
        <button onClick={() => setPicked(null)}>Now</button></div>
      : significant && <button className="extreme" disabled={busy} onClick={() => reviewDay(peak.day)}>
        <Icon name="history" />{trough ? 'Low' : 'High'} <b>{m.format(peak[metric])}</b> on day {Math.floor(peak.day)}<Icon name="arrow" />
      </button>}
    {expanded && <p className="measure-info">{m.description}</p>}
  </div>;
}

export function Markets({ items }: { items: Bulletin[] }) {
  const history = useAtlas(s => s.history), review = useAtlas(s => s.review), snap = useAtlas(s => s.snap);
  const chosen = useAtlas(s => s.indicator), expanded = useAtlas(s => s.overlay === 'market');
  const data = useMemo(() => visibleHistory({ history, review, snap }), [history, review, snap]);
  const panel = useRef<HTMLElement>(null);
  const position = useAtlas(s => s.suez?.shot);
  const obscured = useAtlas(s => s.drawer || s.tray || s.overlay === 'log' || s.bare || !!s.caption);
  useEffect(() => {
    const globe = getGlobe(), node = panel.current;
    if (!globe || !node || obscured) return;
    const measure = () => globe.setMarketBounds(node.getBoundingClientRect());
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    addEventListener('resize', measure);
    measure();
    return () => {
      observer.disconnect();
      removeEventListener('resize', measure);
      globe.setMarketBounds(null);
    };
  }, [expanded, position, obscured]);
  const short = useMemo(() => data.slice(-90), [data]);
  const latest = data[data.length - 1];
  const signal = (key: Indicator) => review == null ? items.find(n => n.metric === key)?.day : undefined;
  if (!latest) return null;
  return <section ref={panel} className={`markets${expanded ? ' expanded' : ''}`} aria-label="World markets">
    <button className="world-link" onClick={openWorld}><Icon name="world" />World figures<Icon name="arrow" /></button>
    <Chart key={chosen} metric={chosen} data={data} expanded={expanded} signal={signal(chosen)} />
    <div className="quotes">
      {indicators.map(key => {
        const m = measures[key], v = latest[key], tone = deviation(key, v);
        const day = signal(key);
        return <button key={key} className={`ticker ${tone}`} data-metric={key} aria-pressed={key === chosen}
          aria-label={`${m.name} ${m.format(v)}. Inspect history`}
          onClick={() => {
            if (expanded || matchMedia('(max-width: 979px), (max-height: 640px)').matches) inspectMarket(key);
            else useAtlas.setState({ indicator: key, marketDay: null });
          }}>
          {day != null && <i key={day} className="quote-pulse" aria-hidden="true" />}
          <span>{m.name}</span><em>{m.short}</em><Spark metric={key} data={short} />
          <b>{m.format(v)}{key === 'equity' && tone !== 'flat' && <small>{fmt.pct(v, 2)}</small>}</b>
        </button>;
      })}
    </div>
  </section>;
}

/** A short, dated reading rather than a stream of flashing prices. The
 * chart and log remain available after the banner leaves the map. */
export function MarketMove({ items }: { items: Bulletin[] }) {
  const history = useAtlas(s => s.history), busy = useAtlas(s => s.busy);
  const hidden = useAtlas(s => !!(s.bare || s.caption || s.intro || s.overlay || s.riding || s.tool || s.tray ||
    s.drawer || s.model || s.review != null || s.suez));
  const [move, setMove] = useState<Move | null>(null);
  const [hold, setHold] = useState(false);
  const now = history[history.length - 1].day;
  const seen = useRef(now);
  const wasBusy = useRef(false);

  useEffect(() => {
    if (hidden || now < seen.current) {
      seen.current = now;
      setMove(null);
      setHold(false);
    } else if (!busy && now > seen.current && (!move || wasBusy.current)) {
      const reading = nextMove(items, seen.current);
      seen.current = now;
      setMove(reading);
      setHold(false);
    }
    wasBusy.current = busy;
  }, [items, now, hidden, busy, move]);
  useEffect(() => {
    if (!move || hold) return;
    const end = window.setTimeout(() => setMove(null), 5200);
    return () => clearTimeout(end);
  }, [move, hold]);

  if (!move || hidden || busy || move.day > now) return null;
  const { metric } = move, data = movement(history, move);
  const m = measures[metric], p = data[data.length - 1], day = p.day;
  const value = metric === 'equity' ? fmt.pct(p.equity, 2) : m.format(p[metric]);
  const { line, x, y, base } = trace(data, metric, 100, 42);
  return <section className="market-move" key={move.day} aria-label="Market update"
    onFocus={() => setHold(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setHold(false); }}
    onPointerEnter={e => { if (e.pointerType === 'mouse') setHold(true); }}
    onPointerLeave={e => { if (!e.currentTarget.contains(document.activeElement)) setHold(false); }}>
    <span className="market-announcement" role="status">{items.find(n => n.metric === metric && n.day === move.day)?.text}</span>
    <button className="read-move" onClick={() => inspectMarket(metric, day)}>
      <svg viewBox="-2 -2 106 46" aria-hidden="true">
        <path d={`M0 ${base}H100`} className="normal" />
        <path d={`${line}V${base}H0Z`} fill="currentColor" opacity=".14" />
        <path d={line} className="sweep" pathLength="1" />
        <circle cx={x(p)} cy={y(p[metric])} r="3" fill="currentColor" />
      </svg>
      <span><em>Day {Math.floor(day)}</em> {m.name}
        <span><strong>{value}</strong>{metric === 'box' ? 'normal' : 'vs normal'}<Icon name="external" /></span>
      </span>
    </button>
    <button className="dismiss" aria-label="Dismiss update" onClick={() => { seen.current = now; setMove(null); setHold(false); }}>
      <Icon name="close" />
    </button>
  </section>;
}
