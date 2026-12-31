import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { DayClock, JumpControls } from './DayClock';
import { clockSuffix, deadline, recordedEvents, ruler } from './day-clock';
import { extremes, measures, nearest, timeAxis } from './impact';
import { turningPoint } from './market-analysis';
import { lookBack, setPlaying, useAtlas, visibleHistory, type Indicator, type Sample } from './store';

// All figures come from the same observation. No interpolation between
// daily readings, and no data from the future when inspecting a replay.
function Observation({ sample, indicator, span }: { sample: Sample; indicator: Indicator; span: number }) {
  const keys = new Set<Indicator>([indicator, 'box', 'arrivals', 'cpi']);
  const position = sample.day / span;
  return <output style={{ left: `${100 * position}%` }}
    className={position < 1 / 3 ? 'start' : position > 2 / 3 ? 'end' : ''}>
    <strong>Model day {deadline(sample.day)}</strong>
    {[...keys].map(key => <span key={key}>
      {measures[key].short} <b>{measures[key].format(sample[key])}</b>
    </span>)}
  </output>;
}

export function Timeline() {
  const snap = useAtlas(s => s.snap)!, history = useAtlas(s => s.history);
  const review = useAtlas(s => s.review), marks = useAtlas(s => s.marks);
  const indicator = useAtlas(s => s.indicator), marketDay = useAtlas(s => s.marketDay);
  const busy = useAtlas(s => s.busy);
  const track = useRef<HTMLDivElement>(null);
  const data = useMemo(() => visibleHistory({ snap, history, review }), [snap, history, review]);
  const [probe, setProbe] = useState<number | null>(null);
  const day = review ?? snap.day;
  const m = measures[indicator];
  const { now, count, step, span, next } = timeAxis(history, data);
  const ticks = useMemo(() => ruler(step, count)
    .map(d => `M${d * 1000 / span} 0v${d * 2 % step === 0 ? 4 : 2.5}`).join(''), [step, count, span]);
  const x = (n: number) => `${100 * n / span}%`;
  const date = (e: PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const day = ((e.clientX - rect.left) / rect.width) * span;
    return Math.max(0, Math.min(span, day));
  };
  const path = useMemo(() => {
    const { low, high } = extremes(data, indicator);
    const { trough, peak, significant } = turningPoint(indicator, low, high);
    const lo = Math.min(m.normal - m.range, low[indicator]);
    const hi = Math.max(m.normal + m.range, high[indicator]);
    const y = (v: number) => 2 + 25 * (hi - v) / (hi - lo);
    const line = data.map((p, i) => `${i ? 'L' : 'M'}${(1000 * p.day / span).toFixed(2)} ${y(p[indicator]).toFixed(1)}`).join('');
    return {
      line, base: y(m.normal), y,
      record: significant ? { day: peak.day, y: y(peak[indicator]), value: m.format(peak[indicator]), label: trough ? 'Low' : 'High' } : null,
      area: `${line}L${1000 * data[data.length - 1].day / span} 30H0Z`,
    };
  }, [data, m, indicator, span]);
  const until = next != null && next <= span && next > day ? next : null;
  // Match lookBack: a position just before a tick must never preview its result.
  let point = null;
  if (probe != null && probe <= day) {
    const i = nearest(data, probe);
    point = data[i > 0 && data[i].day > probe + 1e-6 ? i - 1 : i];
  }
  const past = useMemo(() => recordedEvents(marks, snap.day), [marks, snap.day]);
  // An intervention can change its name after the user edits its severity.
  // Read labels from the selected snapshot in replay, never from later edits.
  const labels = useMemo(() => new Map((review == null ? marks : snap.events).map(e => [e.id, e.label])), [review, marks, snap]);
  const last = past.at(-1);
  const start = last?.start, event = last && labels.get(last.id);
  const { record } = path;
  const grid = useMemo(() => Array.from({ length: count + 1 }, (_, i) =>
    <span key={i} style={{ left: `${100 * i / count}%` }}>D{i * step}</span>), [step, count]);
  const current = data[data.length - 1];
  const reading = m.format(current[indicator]);
  const seek = (at: number) => {
    setPlaying(false);
    lookBack(at);
    track.current?.focus({ preventScroll: true });
  };
  return <footer className="time" aria-busy={busy}>
    <DayClock />
    <div className="time-history">
      <div className="track-label">
        <strong><em>{m.short}</em><b>{reading}</b></strong>
        {record && <button className="record-link" disabled={busy} onClick={() => seek(record.day)}
          title={`Replay day ${deadline(record.day)}`}
          aria-label={`Review ${m.name} ${record.label.toLowerCase()} of ${record.value} on day ${deadline(record.day)}`}>
          <em>{m.short}</em>
          {record.label} <b>{record.value}</b> <span>D{Math.floor(record.day)}<span className="record-hour">{clockSuffix(record.day)}</span></span>
        </button>}
        {start != null && <button className="event-link" disabled={busy} onClick={() => seek(start)}
          title={event ? `Replay the start of ${event}` : 'Replay the start of the latest intervention'}
          aria-label={`Review the start of ${event ?? 'the latest intervention'} on day ${deadline(start)}`}>
          Start <span>D{deadline(start)}</span>
        </button>}
        {until != null && <span className="expiry">{snap.events.length > 1 ? 'First expiry' : 'Ends'} D{deadline(until)}</span>}
        {start == null && !record && <span className="seek-help">Model timeline{now >= 1 && ' · Drag to review'}</span>}
      </div>
      <div className="track" ref={track} role="slider" tabIndex={0} aria-label={`Timeline. ${m.name}. Move back to review earlier days`}
        aria-disabled={busy} aria-valuemin={0} aria-valuemax={now} aria-valuenow={day} aria-valuetext={`Day ${deadline(day)}, ${m.name} ${reading} at day ${deadline(current.day)}`}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0 || busy) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const at = Math.min(now, date(e));
          setProbe(at);
          lookBack(at);
        }}
        onPointerMove={e => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            const at = Math.min(now, date(e));
            setProbe(at);
            lookBack(at);
          } else if (e.pointerType === 'mouse') setProbe(date(e));
        }} onPointerLeave={() => setProbe(null)} onLostPointerCapture={() => setProbe(null)}
        onKeyDown={e => {
          const d = ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : 0;
          if (busy) return;
          if (d || e.key === 'Home' || e.key === 'End') {
            setProbe(null);
            e.preventDefault();
            lookBack(e.key === 'Home' ? 0 : e.key === 'End' ? now : Math.max(0, day + d * (e.shiftKey ? 10 : 1)));
          }
        }}>
        <div className="track-plot">
          {past.map(e => <i key={e.id} className="event-period" style={{ left: x(e.start), width: x(e.duration) }} />)}
          <svg className="strip" viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="track-fill" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="var(--transport-accent)" stopOpacity=".22" /><stop offset="1" stopColor="var(--transport-accent)" stopOpacity=".01" />
              </linearGradient>
            </defs>
            <path className="under-line" d={path.area} />
            <path d={`M0 ${path.base}H1000`} className="guide" />
            <path d={path.line} className="observed" />
          </svg>
          <i className="time-point" style={{ left: x(current.day), top: `${path.y(current[indicator]) * 100 / 30}%` }} />
          {point && point.day < day && <i className="time-probe" style={{ left: x(point.day), top: `${path.y(point[indicator]) * 100 / 30}%` }} />}
          {record && record.day !== day && <i className="record-pin" style={{ left: x(record.day), top: `${record.y * 100 / 30}%` }} />}
        </div>
        <div className="evbars">
          <i className="elapsed" style={{ width: x(day) }} />
          {until != null && <i className="scheduled" style={{ left: x(day), width: x(until - day) }} />}
          {past.map(e => <span key={e.id} style={{ left: x(e.start), width: x(e.duration) }}
            title={`${labels.get(e.id) ?? 'Intervention'} on day ${deadline(e.start)}`} className={e.active ? 'live' : ''} />)}
        </div>
        <div className={span >= 1000 ? 'ticks long' : 'ticks'} aria-hidden="true">
          <svg viewBox="0 0 1000 4" preserveAspectRatio="none"><path d={ticks} /></svg>
          {grid}
        </div>
        {until != null && <i className="due" style={{ left: x(until) }} title={`Next scheduled end on day ${deadline(until)}`} />}
        {marketDay != null && marketDay < day && <i className="needle pinned" style={{ left: x(marketDay) }} aria-hidden="true" />}
        <i className="needle" style={{ left: x(day) }} />
        {point && <>
          <i className="probe-rule" style={{ left: x(point.day) }} aria-hidden="true" />
          <Observation sample={point} indicator={indicator} span={span} />
        </>}
      </div>
    </div>
    <JumpControls />
  </footer>;
}
