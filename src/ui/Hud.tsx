import { showOverlay } from './store';
import { activeName, daysLeft } from './interventions';
import { inspectItem } from './Events';
import type { Bulletin } from './impact';
import { reviewDay } from './Markets';

import { stepOff } from './focus';
import { branch, endStory, getGlobe, live, useAtlas } from './store';
import { ActionIcon, Icon } from './Symbols';

export function Caption() { const c = useAtlas((s) => s.caption); if (!c) return null; return <div className="film"><p key={c.i} role="status">{c.text}</p><div><span aria-hidden>{Array.from({ length: c.n }, (_, i) => <i key={i} className={i <= c.i ? 'done' : ''} />)}</span><button className="text" onClick={endStory}>Leave the story</button></div></div>; }
export function Banner() {
  const { review, riding, rideDetour, sel, caption, world: w } = useAtlas(); if (caption) return null;
  if (review != null) return <div className="banner"><strong>Review · Day {Math.floor(review)}</strong><button className="text" onClick={branch} title="Discard later days and continue from here">Replace later days</button><button className="solid" onClick={live}>Back to now</button></div>;
  if (riding && sel?.kind === 'ship') {
    const track = getGlobe()?.ships.tracks[sel.id], v = track?.v;
    const detour = rideDetour && rideDetour.track === track ? rideDetour : null;
    return <div className="banner voyage">
      <strong>{v ? `${w!.gateways[v.from].name} → ${w!.gateways[v.to].name}` : 'Riding along'}
        <span>Simulation{detour && ` · +${detour.extraDays.toFixed(1)} days`}</span>
      </strong>
      <em>Drag to look around, scroll to move closer</em>
      <button className="solid" onClick={stepOff}><Icon name="back" />{detour ? 'Back to route' : 'Step off'}</button>
    </div>;
  }
  return null;
}

export function Status() {
  const snap = useAtlas(s => s.snap)!, w = useAtlas(s => s.world)!;
  const review = useAtlas(s => s.review), busy = useAtlas(s => s.busy);
  const open = useAtlas(s => s.overlay === 'log');
  const current = snap.events.at(-1);
  if (!current) return null;
  const left = daysLeft(current, review ?? snap.day);
  const action = current.kind === 'output' ? 'lockdown' : current.kind === 'embargo' ? 'blockade' : current.kind;
  const name = activeName(w, current);
  const title = `${name}, ${Math.round(current.severity * 100)}%${left == null ? '' : `, ${left} days left`}. Open event log`;
  return <button title={title} aria-label={title} aria-expanded={open} className={`operation ${review != null || busy ? '' : 'confirmed'}`}
    key={current.id} onClick={() => showOverlay(open ? null : 'log')}>
    <ActionIcon kind={action} />
    <b>{name}</b>
    <span>{left == null ? `${Math.round(current.severity * 100)}%` : <>
      {current.passage == null && current.gateway == null && <span className="strength-readout">{Math.round(current.severity * 100)}%</span>}
      {left} {left === 1 ? 'day' : 'days'} left
    </>}</span>
    {snap.events.length > 1 && <em>+{snap.events.length - 1}</em>}
    <Icon name="down" />
    {left != null && <i style={{ transform: `scaleX(${Math.max(0, 1 - (snap.day - current.start) / current.duration!)})` }} />}
  </button>;
}

export function Feed({ items }: { items: Bulletin[] }) {
  const review = useAtlas(s => s.review), busy = useAtlas(s => s.busy);
  const open = useAtlas(s => s.overlay === 'log');
  const signal = items.find(n => n.metric);
  const recent = items.find(n => !n.metric);
  const latest = [signal, recent].filter((n): n is Bulletin => !!n);
  if (!items.length) return null;
  return <div className="feed">
    <button className="log-link" onClick={() => showOverlay(open ? null : 'log')} aria-expanded={open}>
      <Icon name="log" />Event log<Icon name="arrow" />
    </button>
    <ol>{latest.map(n =>
      <li key={`${n.day}-${n.text}`} className={`${n.tone} ${busy || review != null ? '' : 'arrive'}`}>
        <button className="day-link" disabled={busy} aria-label={`View day ${Math.floor(n.day)}`} onClick={() => reviewDay(n.day)}>D{Math.floor(n.day)}</button>
        <button className="headline" title={n.text} onClick={() => inspectItem(n)}>{n.text}</button>
      </li>)}
    </ol>
  </div>;
}
