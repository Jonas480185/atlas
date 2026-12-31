import { useEffect, useMemo, useState } from 'react';
import { activeName, daysLeft } from './interventions';
import { revisit } from './focus';
import { Icon } from './Symbols';
import { inspectMarket, reviewDay } from './Markets';
import { milestones, type Bulletin } from './impact';
import type { SimEvent } from '../sim/events';
import { editEvent, removeEvent, useAtlas, visibleHistory, visibleNews, select } from './store';

function Active({ e, day }: { e: SimEvent; day: number }) {
  const name = activeName(useAtlas(s => s.world)!, e), busy = useAtlas(s => s.busy);
  const [sev, setSev] = useState(e.severity), [dur, setDur] = useState(e.duration == null ? '' : String(e.duration)), tar = e.kind === 'tariff';
  useEffect(() => setSev(e.severity), [e.severity]);
  useEffect(() => setDur(e.duration == null ? '' : String(e.duration)), [e.duration]);
  const left = e.duration == null ? '' : `${Math.max(0, Math.ceil(e.start + e.duration - day))} left`;
  const commit = () => { if (Math.abs(sev - e.severity) > 0.004) editEvent(e.id, { severity: sev }); }, commitDur = () => { const n = dur.trim() === '' ? null : Math.max(1, Math.round(+dur) || 1); if (n !== e.duration) editEvent(e.id, { duration: n }); };
  return (
    <li className="ev">
      <div><strong>{name}</strong><button className="text" onClick={() => removeEvent(e.id)} aria-label={`End: ${name}`}>End</button></div>
      <label><span>{tar ? 'Rate' : e.kind === 'output' ? 'Capacity cut' : e.kind === 'blockade' ? 'Strength' : 'Traffic stopped'}</span><input type="range" min={0.05} max={tar ? 1.5 : 1} step={0.05} value={sev} onChange={(x) => setSev(+x.target.value)} onPointerUp={commit} onKeyUp={commit} onBlur={commit} /><b>{Math.round(sev * 100)}%</b></label>
      {(e.passage != null || e.gateway != null || e.kind === 'blockade') && <button className="locate-event" disabled={busy} onClick={() => revisit(e)}><Icon name="view"/> Inspect in 3D</button>}
      <label><span>Lasts</span><input className="num" inputMode="numeric" maxLength={5} placeholder="no end" value={dur} onChange={(x) => setDur(x.target.value.replace(/\D/g, ''))} onBlur={commitDur} onKeyDown={(x) => x.key === 'Enter' && x.currentTarget.blur()} /><em>{dur ? `days, ${left}` : 'open-ended'}</em></label>
    </li>
  );
}
/** Measure thresholds are global. The engine also reports local bottlenecks
 * and prices. Keep the two sources separate until we have the selected day. */
export function useBulletins() {
  const history = useAtlas(s => s.history), review = useAtlas(s => s.review);
  const snap = useAtlas(s => s.snap), news = useAtlas(s => s.news);
  return useMemo(() => {
    const changes = milestones(visibleHistory({ history, review, snap }));
    const actual = visibleNews({ news, review }).filter(n => n.metric == null);
    return [...changes, ...actual].sort((a, b) => b.day - a.day);
  }, [history, review, snap, news]);
}

export function inspectItem(n: Bulletin) {
  const w = useAtlas.getState().world!;
  if (n.metric) inspectMarket(n.metric, n.day);
  else if (n.passage != null) select({ kind: 'passage', passage: n.passage });
  else if (n.gateway != null) select({ kind: 'port', port: n.gateway });
  else if (n.area != null) select({ kind: 'area', area: n.area, iso: w.areas[n.area].id, name: w.areas[n.area].name });
  else reviewDay(n.day);
}

export function Events({ items }: { items: Bulletin[] }) {
  const snap = useAtlas(s => s.snap)!, w = useAtlas(s => s.world)!;
  const review = useAtlas(s => s.review), locked = review != null, busy = useAtlas(s => s.busy);
  const [all, setAll] = useState(false);
  return <>
    {snap.events.length > 0 && <section><h2>In force</h2>
      <ul className="evs">{snap.events.map(e => locked
        ? <li className="ev" key={e.id}><strong>{activeName(w, e)}</strong> · {Math.round(e.severity * 100)}%
          {e.duration != null && ` · ${daysLeft(e, review ?? snap.day)} days left`}</li>
        : <Active key={e.id} e={e} day={snap.day} />)}</ul>
    </section>}
    <section>
      <h2>Event log</h2>
      {!items.length && <p className="hint">Close a passage or choose a scenario to start a chain of events.</p>}
      <ol className="news">{(all ? items : items.slice(0, 12)).map((n, i) =>
        <li key={`${n.day}-${n.text}-${items.length - i}`} className={n.tone}>
          <button className="news-day" disabled={busy} onClick={() => reviewDay(n.day)}
            aria-label={`Pause at day ${Math.floor(n.day)}`}>Day {Math.floor(n.day)}</button>
          <button onClick={() => inspectItem(n)}>{n.text}
            <Icon name={n.metric ? 'chart' : n.area != null || n.passage != null || n.gateway != null ? 'cross' : 'history'} />
          </button>
        </li>)}
      </ol>
      {items.length > 12 && <button className="text" onClick={() => setAll(!all)}>
        {all ? 'Show fewer' : `Show all ${items.length} entries`}
      </button>}
    </section>
  </>;
}
