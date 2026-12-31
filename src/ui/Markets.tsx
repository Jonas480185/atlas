import { useEffect, useMemo, useRef, useState } from 'react';
import { Traffic } from './Traffic';
import { ordered, ratio } from './terminal';
import { fmt } from './charts';
import { deviation, isPair, isStock, measures, movement, nearest, nextMove, type Bulletin, type Move } from './impact';
import { Chart, inspectMarket } from './MarketChart';
import { groupOf, marketTitle, trace } from './market-analysis';
import { Icon } from './Symbols';
import { getGlobe, openWorld, showOverlay, useAtlas, visibleHistory, type Indicator, type Sample } from './store';

export { inspectMarket, reviewDay } from './MarketChart';

const compactWatch = '(max-width: 979px), (max-height: 640px)';

function Spark({ data, metric }: { data: Sample[]; metric: Indicator }) {
  const { line, x, y, base } = trace(data, metric, 60, 22);
  const end = data[data.length - 1];
  return <svg className="spark" viewBox="-1 0 64 22" aria-hidden="true">
    <path d={`M0 ${base}H60`} strokeDasharray="2 3" opacity=".35" />
    {Math.floor(end.day) !== Math.floor(data[0].day) && <path d={line} />}<circle cx={x(end)} cy={y(end[metric])} r="1.9" fill="currentColor" />
  </svg>;
}

export function Markets({ items }: { items: Bulletin[] }) {
  const history = useAtlas(s => s.history), review = useAtlas(s => s.review), snap = useAtlas(s => s.snap);
  const chosen = useAtlas(s => s.indicator), expanded = useAtlas(s => s.overlay === 'market');
  const data = useMemo(() => visibleHistory({ history, review, snap }), [history, review, snap]);
  const panel = useRef<HTMLElement>(null);
  const source = useAtlas(s => s.marketSource);
  const untouched = useAtlas(s => !s.marks.length);
  const [hover, setHover] = useState<number | null>(null);
  const position = useAtlas(s => s.scene?.shot);
  const travelling = useAtlas(s => !!s.riding || !!s.scene);
  const obscured = useAtlas(s => s.drawer || s.tray || s.overlay === 'log' || s.bare || !!s.caption);
  useEffect(() => {
    const globe = getGlobe(), node = panel.current;
    if (!globe || !node || obscured) return;
    const measure = () => globe.setMarketBounds(node.getBoundingClientRect());
    // The entrance animation moves the panel without changing its size.
    const settled = (event: AnimationEvent) => { if (event.target === node) measure(); };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    node.addEventListener('animationend', settled);
    addEventListener('resize', measure);
    measure();
    return () => {
      observer.disconnect();
      node.removeEventListener('animationend', settled);
      removeEventListener('resize', measure);
      globe.setMarketBounds(null);
    };
  }, [expanded, position, obscured, travelling, review != null]);
  const [small, setSmall] = useState(() => matchMedia(compactWatch).matches);
  const traffic = (!travelling || expanded) && (source === 'traffic' || source === 'auto' && untouched);
  const group = groupOf(chosen);
  const remembered = useRef<Record<string, Indicator>>({ Stocks: 'us500', FX: 'eurUsd', Economy: 'cpi' });
  const primary = useRef<Indicator>('us500');
  useEffect(() => {
    const query = matchMedia(compactWatch);
    const resize = () => setSmall(query.matches);
    query.addEventListener('change', resize);
    return () => query.removeEventListener('change', resize);
  }, []);
  useEffect(() => {
    remembered.current[group] = chosen;
    if (group !== 'Economy') primary.current = chosen;
    setHover(null);
    const list = panel.current?.querySelector('.quote-table .quotes');
    const chart = panel.current?.querySelector('.chart-detail');
    if (chart) chart.scrollTop = 0;
    if (list) list.scrollTop = 0;
    if (panel.current) panel.current.scrollTop = 0;
  }, [chosen, expanded, group, traffic]);

  // While comparing past quotes, keep the whole watchlist on the pinned day.
  const pinned = useAtlas(s => s.marketDay);
  const compact = small && !expanded;
  const selected = compact ? null : pinned;
  useEffect(() => {
    if (compact && pinned != null) useAtlas.setState({ marketDay: null });
  }, [compact, pinned]);
  const reference = selected ?? (!traffic && !compact ? hover : null);
  const index = reference == null || !data.length ? data.length - 1 : nearest(data, reference);
  const short = useMemo(() => data.slice(Math.max(0, index - 89), index + 1), [data, index]);
  const latest = data[index];
  const signal = (key: Indicator) => review == null && selected == null ? items.find(n => n.metric === key)?.day : undefined;
  if (!latest) return null;
  const focus = group === 'Economy' ? primary.current : chosen;
  const mini = compact || (travelling && !expanded);
  const rows: Indicator[] = mini ? [focus, 'cpi', 'box', 'arrivals']
    : [...ordered.filter(k => groupOf(k) === group), ...ordered.filter(k => groupOf(k) !== group)];
  const prev = data[nearest(data, Math.floor(latest.day) - 1)];
  const yesterday = Math.abs(prev.day - Math.floor(latest.day) + 1) < 1e-6 ? prev : null;
  const close = () => {
    showOverlay(null);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLButtonElement>('.chart-name button,.desk-expand,.ticker')?.focus({ preventScroll: true }));
  };
  function choose(key: Indicator, keyboard: boolean) {
    if (expanded || small) inspectMarket(key, selected);
    else useAtlas.setState({ indicator: key, marketSource: 'scenario' });
    if (keyboard) requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('.market-chart,.sector-map button')?.focus({ preventScroll: true }));
  }

  return <section ref={panel} className={`markets${expanded ? ' expanded' : ''}${mini ? ' mini' : ' terminal'}${traffic ? ' archive' : ''}`} aria-label="World markets">
    <button className="world-link" onClick={openWorld} aria-label="World figures"><Icon name="world" />World figures<Icon name="arrow" /></button>
    {!compact && <>
      <div className="market-switch" role="group" aria-label="Market view">
        <button className="historical" aria-pressed={traffic} onClick={() => useAtlas.setState({ marketSource: 'traffic', marketDay: null })} title="Historical vessel traffic from IMF PortWatch"><Icon name="ship"/>History</button>
        {(['Stocks', 'FX', 'Economy'] as const).map(name =>
          <button key={name} onClick={e => choose(remembered.current[name], e.detail === 0)} aria-pressed={!traffic && group === name}
            title={name === 'FX' ? 'Currencies' : name}><Icon name={name === 'FX' ? 'currency' : name === 'Stocks' ? 'chart' : 'economy'}/>{name}</button>)}
      </div>
      {traffic ? <Traffic expanded={expanded} close={close} /> :
        <Chart metric={chosen} data={data} expanded={expanded} signal={signal(chosen)} hover={hover} setHover={setHover} close={close} />}
    </>}
    {(!traffic || compact) && <div className="quote-table">
      {!mini && <div className="list-head">
        <b>Model · D{Math.floor(latest.day)}</b><span title="Up to 90 readings ending on the displayed day">Trend</span><span>Value</span><span title="Change since the previous daily reading">1D</span><span>From start</span>
      </div>}
      <div className="quotes">
      {rows.map((key, index) => {
        const m = measures[key], v = latest[key], tone = deviation(key, v);
        const day = signal(key), isMarket = isPair(key) || isStock(key);
        const delta = yesterday ? ratio(v, yesterday[key]) : null;
        return <button key={key} className={`ticker ${tone}${isMarket ? ' instrument' : ''}`} data-metric={key}
          data-group-start={index > 0 && groupOf(key) !== groupOf(rows[index - 1]) || undefined} aria-pressed={key === chosen}
          aria-label={`${m.name} ${m.format(v)}. Inspect history`}
          onClick={e => choose(key, e.detail === 0)}>
          {day != null && <i key={day} className="quote-pulse" aria-hidden="true" />}
          <span>{mini && isMarket && group === 'Economy' ? m.short : marketTitle(key)}</span><em>{m.short}{compact && isMarket && <Icon name="down" />}</em><Spark metric={key} data={short} />
          <b>{m.format(v)}{isMarket && mini && (!compact || tone !== 'flat') && <small>{fmt.pct(v, 2)}</small>}</b>
          {!mini && <>
            <small className={`daily ${delta == null ? 'flat' : deviation(key, delta)}`}>{delta == null || key === 'rerouted' ? '—' : fmt.pct(delta, 2)}</small>
            <small>{key === 'rerouted' ? '—' : fmt.pct(v, 2)}</small>
          </>}
        </button>;
      })}
      </div>
    </div>}
  </section>;
}

/** A short, dated reading rather than a stream of flashing prices. The
 * chart and log remain available after the banner leaves the map. */
export function MarketMove({ items }: { items: Bulletin[] }) {
  const history = useAtlas(s => s.history), busy = useAtlas(s => s.busy);
  const watching = useAtlas(s => s.indicator);
  const hidden = useAtlas(s => !!(s.bare || s.caption || s.intro || s.overlay || s.riding || s.tool || s.tray ||
    s.drawer || s.model || s.review != null || s.scene));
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
      const reading = nextMove(items, seen.current, watching);
      seen.current = now;
      setMove(reading);
      setHold(false);
    }
    wasBusy.current = busy;
  }, [items, now, hidden, busy, move, watching]);
  useEffect(() => {
    if (!move || hold) return;
    const end = window.setTimeout(() => setMove(null), 5200);
    return () => clearTimeout(end);
  }, [move, hold]);

  if (!move || hidden || busy || move.day > now) return null;
  const { metric } = move, data = movement(history, move);
  const m = measures[metric], p = data[data.length - 1], day = p.day;
  const value = isStock(metric) || isPair(metric) ? fmt.pct(p[metric], 2) : m.format(p[metric]);
  const { line, x, y, base } = trace(data, metric, 100, 42);
  return <section className={`market-move ${deviation(metric, p[metric])}`} key={move.day} aria-label="Market update"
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
      <span><em>Day {Math.floor(day)}</em> {isPair(metric) || isStock(metric) ? m.short : m.name}
        <span><strong>{value}</strong>{metric === 'box' ? 'normal' : isStock(metric) || isPair(metric) ? 'vs start' : 'vs normal'}<Icon name="external" /></span>
      </span>
    </button>
    <button className="dismiss" aria-label="Dismiss update" onClick={() => { seen.current = now; setMove(null); setHold(false); }}>
      <Icon name="close" />
    </button>
  </section>;
}
