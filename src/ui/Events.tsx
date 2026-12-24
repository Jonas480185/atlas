import { useEffect, useState } from 'react';
import type { SimEvent } from '../sim/events';
import { SCENARIOS } from './scenarios';
import { addEvents, editEvent, getGlobe, removeEvent, reset, select, useAtlas } from './store';

function Active({ e, day }: { e: SimEvent; day: number }) {
  const [sev, setSev] = useState(e.severity), [dur, setDur] = useState(e.duration == null ? '' : String(e.duration)), tar = e.kind === 'tariff';
  useEffect(() => setSev(e.severity), [e.severity]);
  const left = e.duration == null ? '' : `${Math.max(0, Math.ceil(e.start + e.duration - day))} left`;
  const commit = () => { if (Math.abs(sev - e.severity) > 0.004) editEvent(e.id, { severity: sev }); }, commitDur = () => { const n = dur.trim() === '' ? null : Math.max(1, Math.round(+dur) || 1); if (n !== e.duration) editEvent(e.id, { duration: n }); };
  return (
    <li className="ev">
      <div><strong>{e.label}</strong><button className="text" onClick={() => removeEvent(e.id)} aria-label={`End: ${e.label}`}>End</button></div>
      <label><span>{tar ? 'Rate' : e.kind === 'output' ? 'Output lost' : 'Traffic stopped'}</span><input type="range" min={0.05} max={tar ? 1.5 : 1} step={0.05} value={sev} onChange={(x) => setSev(+x.target.value)} onPointerUp={commit} onKeyUp={commit} onBlur={commit} /><b>{Math.round(sev * 100)}%</b></label>
      <label><span>Lasts</span><input className="num" inputMode="numeric" placeholder="no end" value={dur} onChange={(x) => setDur(x.target.value.replace(/\D/g, ''))} onBlur={commitDur} onKeyDown={(x) => x.key === 'Enter' && x.currentTarget.blur()} /><em>{dur ? `days, ${left}` : 'open-ended'}</em></label>
    </li>
  );
}
export function Events() {
  const snap = useAtlas((s) => s.snap)!, w = useAtlas((s) => s.world)!, news = useAtlas((s) => s.news), live = new Set(snap.events.map((e) => e.label)), [all, setAll] = useState(false);
  return (<>
    {snap.events.length > 0 && <section><h2>In force<button className="text" onClick={reset}>Start over</button></h2><ul className="evs">{snap.events.map((e) => <Active key={e.id} e={e} day={snap.day} />)}</ul></section>}
    {news.length > 0 && <section><h2>What followed</h2><ol className="news">{(all ? news : news.slice(0, 7)).map((n, i) => <li key={news.length - i} className={n.tone}><time>Day {Math.floor(n.day)}</time>{n.area != null || n.passage != null ? <button onClick={() => (n.passage != null ? select({ kind: 'passage', passage: n.passage }) : select({ kind: 'area', area: n.area!, iso: w.areas[n.area!].id, name: w.areas[n.area!].name }))}>{n.text}</button> : <span>{n.text}</span>}</li>)}</ol>{news.length > 7 && <button className="text" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${news.length}`}</button>}</section>}
    <section><h2>{live.size ? 'Add another event' : 'Trigger an event'}</h2>
      <ul className="scen">{SCENARIOS.map((s) => { const ev = s.events(w), on = ev.every((e) => live.has(e.label)); return <li key={s.id}><button disabled={on} onClick={() => { addEvents(ev); select(null); getGlobe()?.ctl.fly(s.view, 2.2); }}><strong>{s.name}</strong><span>{on ? 'In force' : s.note}</span></button></li>; })}</ul>
      <p className="hint">Events combine. For anything else, type it above, or pick a strait, port or country on the globe.</p></section>
  </>);
}
