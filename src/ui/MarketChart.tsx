import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { fmt } from './charts';
import { deadline } from './day-clock';
import { deviation, economyKeys, isBasket, isPair, measures, nearest, pairs, stockKeys } from './impact';
import { dailyRatio, groupOf, marketTitle, trace, turningPoint } from './market-analysis';
import { MarketDetails } from './MarketDetails';
import { Icon } from './Symbols';
import { getGlobe, lookBack, setPlaying, showOverlay, useAtlas, type Indicator, type Sample } from './store';

export function reviewDay(day: number) {
  if (useAtlas.getState().busy) return;
  setPlaying(false);
  showOverlay(null);
  lookBack(day);
}

export function inspectMarket(indicator: Indicator, marketDay: number | null = null) {
  // Closing a country or world drawer clears the previous market selection.
  showOverlay('market');
  useAtlas.setState({ indicator, marketDay });
}

// Nudge a newly observed quote in its actual direction. Never animate a
// scrub, a jump across days or a price that rounds to the same reading.
function Reading({ point, metric, watching }: { point: Sample; metric: Indicator; watching: boolean }) {
  const node = useRef<HTMLElement>(null);
  const last = useRef({ point, metric, watching });
  const price = measures[metric].format(point[metric]);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { point, metric, watching };
    if (!node.current || !before.watching || !watching || before.metric !== metric ||
        point.day <= before.point.day || point.day - before.point.day > 1.001 ||
        measures[metric].format(before.point[metric]) === price ||
        useAtlas.getState().speed > 1 || getGlobe()?.ctl.calm ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rise = point[metric] > before.point[metric];
    const motion = node.current.animate([{ transform: `translateY(${rise ? 3 : -3}px)` }, { transform: 'none' }],
      { duration: 245, easing: 'cubic-bezier(.15,.78,.3,1)' });
    return () => motion.cancel();
  }, [point, metric, price, watching]);
  return <strong ref={node}>{price}</strong>;
}

export function Chart({ metric, data, expanded, signal }: { metric: Indicator; data: Sample[]; expanded: boolean; signal?: number }) {
  const m = measures[metric], gradient = useId();
  const group = groupOf(metric), financial = group !== 'Economy';
  const options = group === 'Stocks' ? stockKeys : group === 'FX' ? pairs : economyKeys;
  const [comparison, setComparison] = useState(true);
  const title = marketTitle(metric), figure = useId();
  const picked = useAtlas(s => s.marketDay);
  const setPicked = (marketDay: number | null) => useAtlas.setState({ marketDay });
  const [hover, setHover] = useState<number | null>(null);
  const busy = useAtlas(s => s.busy);
  const plot = useMemo(() => trace(data, metric, 260, 82, expanded && comparison), [data, metric, expanded, comparison]);
  const { x, y, line, base, low, high, peer, second } = plot;
  const now = data[data.length - 1];
  useEffect(() => {
    if (picked != null && picked > now.day) setPicked(null);
    if (hover != null && hover > now.day) setHover(null);
  }, [now.day, picked, hover]);
  const selected = picked != null && picked <= now.day ? picked : null;
  const cursor = selected ?? hover;
  const index = cursor == null ? data.length - 1 : nearest(data, cursor);
  const point = data[index], value = point[metric];
  const daily = dailyRatio(data, metric, index);
  const at = (e: PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    return data[nearest(data, data[0].day + f * (now.day - data[0].day))].day;
  };
  const { trough, peak, significant } = turningPoint(metric, low, high);
  const highlight = cursor == null && significant && peak !== now;
  const tone = deviation(metric, value);
  const peerVisible = !!peer && !!second;
  const primaryY = y(value) / .82;
  const secondaryY = peer ? y(point[peer]) / .82 : 0;
  // Separate labels in CSS pixels even when two curves meet at the baseline.
  const close = Math.abs(primaryY - secondaryY) < 27;
  const firstAbove = primaryY <= secondaryY;
  const direct = (first: boolean) => close
    ? `clamp(${first === firstAbove ? 8 : 32}px, calc(${(primaryY + secondaryY) / 2}% ${first === firstAbove ? '-' : '+'} 12px), 100% - ${first === firstAbove ? 32 : 8}px)`
    : `clamp(8px, ${first ? primaryY : secondaryY}%, 100% - 8px)`;
  return <div className={`chart-detail ${tone}`}>
    <div className="chart-name">
      {expanded ? <>
        <label className="instrument-picker">
          <b>{title}</b><Icon name="down" />
          <select aria-label={group === 'Stocks' ? 'Stock index' : group === 'FX' ? 'Currency pair' : 'Economic indicator'}
            value={metric} onChange={e => inspectMarket(e.target.value as Indicator, selected)}>
            {options.map(k => <option key={k} value={k}>{marketTitle(k)}</option>)}
          </select>
        </label>
        {financial && <span>Simulated{!isPair(metric) && <small> · base 100</small>}</span>}
        <button onClick={() => showOverlay(null)} aria-label="Collapse chart" aria-expanded="true"><Icon name="close" /></button>
      </> : <button onClick={() => inspectMarket(metric, selected)} aria-label={`Inspect ${m.name}`} aria-expanded="false">
        <b>{title}</b>{financial && <span>Simulated{isBasket(metric) && ' · base 100'}</span>}<Icon name="external" />
      </button>}
    </div>
    <div className="quote" id={figure}>
      <Reading point={point} metric={metric} watching={cursor == null && !busy} />
      {signal != null && <i key={signal} className="quote-pulse" aria-hidden="true" />}
      <span title={financial ? 'Change since the start' : undefined}>{financial ? fmt.pct(value, 2) : metric === 'rerouted' ? 'at sea' : 'vs normal'}</span>
      {expanded && isBasket(metric) && <button className="compare" aria-pressed={comparison}
        onClick={() => setComparison(!comparison)} aria-label={`Compare with ${metric === 'us500' ? 'DAX' : 'S&P 500'}`}>
        <svg viewBox="0 0 23 16" aria-hidden="true"><path d="M1 14 7 8 12 11 22 2M1 3 6 6 10 2 15 7 22 12" /></svg>
        Compare
      </button>}
    </div>
    <figure data-picture="" aria-describedby={figure} aria-label={`${m.name} from day ${Math.floor(data[0].day)} to day ${Math.floor(now.day)}`}
      className={peerVisible ? 'financial-plot paired' : 'financial-plot'}>
    <div className="market-chart" role="slider" tabIndex={0} aria-label={`${m.name} history. Use arrows to inspect, Enter to view a day.`}
      aria-valuemin={0} aria-valuemax={data.length - 1} aria-valuenow={index}
      aria-valuetext={`Day ${deadline(point.day)}, ${m.format(value)}${peerVisible && peer ? `, ${marketTitle(peer)} ${measures[peer].format(point[peer])}` : ''}`}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setPicked(at(e));
        setHover(null);
      }}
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
      <svg viewBox="0 0 260 82" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={gradient} x1="0" x2="0" y1={value >= m.normal ? 0 : 1} y2={value >= m.normal ? 1 : 0}>
          <stop stopColor="currentColor" stopOpacity=".4"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/>
        </linearGradient></defs>
        <path className="guides" d="M0 1H260M0 41H260M0 81H260M65 1v80M130 1v80M195 1v80" />
        <path className="normal" d={`M0 ${base}H260`} />
        <path fill={`url(#${gradient})`} d={`${line}V${base}H0Z`} />
        {peerVisible && second && <path className="peer" d={second} />}
        <path className="curve" d={line} />
        {highlight && <path className="record" d={`M${x(peak)} ${y(peak[metric])} V${base}`} />}
        {cursor != null && <path className="probe" d={`M${x(point)} 0V82`} />}
      </svg>
      {highlight && <i className="turn" style={{ left: `${x(peak) / 2.6}%`, top: `${y(peak[metric]) / .82}%` }} />}
      {peerVisible && <i className="peer cursor" style={{ left: `${x(point) / 2.6}%`, top: `${secondaryY}%` }} />}
      <i className="cursor" style={{ left: `${x(point) / 2.6}%`, top: `${primaryY}%` }} />
    </div>
    {peerVisible && peer && <div className="plot-labels">
      <b style={{ top: direct(true) }}>{title} {m.format(value)}</b>
      <span style={{ top: direct(false) }}>{marketTitle(peer)} {measures[peer].format(point[peer])}</span>
    </div>}
    <figcaption className="chart-ends">
      <span>{now.day < 1 || point.day < 1 ? 'Start' : `Day ${Math.floor(data[0].day)}`}</span>
      {cursor != null && Math.floor(point.day) !== Math.floor(now.day)
        ? <b>Day {Math.floor(point.day)}</b>
        : daily != null && <em className={deviation(metric, daily)} title="Change since the previous daily reading">1d {fmt.pct(daily, 2)}</em>}
      <span>Day {Math.floor(now.day)}</span>
    </figcaption>
    </figure>
    {selected != null ?
      <div className="chart-jump"><button disabled={busy} onClick={() => reviewDay(point.day)}><Icon name="history" />View day {deadline(point.day)}</button>
        <button onClick={() => { setPicked(null); setHover(null); }}>Now</button></div>
      : significant && <button className="extreme" disabled={busy} onClick={() => reviewDay(peak.day)}>
        <Icon name="history" />{trough ? 'Low' : 'High'} <b>{m.format(peak[metric])}</b> on day {deadline(peak.day)}<Icon name="arrow" />
      </button>}
    {expanded && <MarketDetails metric={metric} point={point} />}
  </div>;
}
