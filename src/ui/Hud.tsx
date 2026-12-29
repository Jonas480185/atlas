import { stepOff } from './suez';
import { fmt } from './charts';
import { branch, endStory, getGlobe, live, select, useAtlas, visibleHistory, visibleNews, type Sample } from './store';

const spark = (h: Sample[], k: keyof Sample, base: number, pad: number) => { const s = h.slice(-160), lo = Math.min(base - pad, ...s.map((q) => q[k])), hi = Math.max(base + pad, ...s.map((q) => q[k])), x0 = s[0]?.day ?? 0, w = Math.max(1, (s[s.length - 1]?.day ?? 1) - x0); return s.map((q, i) => `${i ? 'L' : 'M'}${(((q.day - x0) / w) * 92).toFixed(1)} ${(20 - ((q[k] - lo) / (hi - lo)) * 18).toFixed(1)}`).join(''); };
type Metric = { k: keyof Sample; n: string; f: (v: number) => string; b: number; p: number; bad: number };
const ARRIVALS: Metric = { k: 'arrivals', n: 'Goods arriving', f: v => fmt.pct(v, 1), b: 1, p: .005, bad: -1 };
const TOP: Metric[] = [{ k: 'gdp', n: 'World output', f: (v) => fmt.pct(v, 2), b: 1, p: 0.001, bad: -1 }, { k: 'cpi', n: 'Consumer prices', f: (v) => fmt.pct(v, 2), b: 1, p: 0.001, bad: 1 }, { k: 'energy', n: 'Energy price', f: (v) => fmt.pct(v, 0), b: 1, p: 0.02, bad: 1 }, { k: 'box', n: 'Container rate', f: fmt.x, b: 1, p: 0.05, bad: 1 }, { k: 'rerouted', n: 'Ships rerouted', f: v => v ? `≈${fmt.n(v)}` : '0', b: 0, p: 20, bad: 1 }];
/** Headline figures along the top; opens the full set. */
export function Readouts() {
  const state = useAtlas(), { drawer, suez, rideDetour } = state;
  const H = visibleHistory(state), l = H[H.length - 1];
  if (!l) return null;
  const comparing = !!(suez || rideDetour);
  const items = comparing ? [ARRIVALS, TOP[0], TOP[1], TOP[3], TOP[4]] : TOP;
  return <button className={comparing ? 'reads comparing' : 'reads'} aria-expanded={drawer} aria-label="World figures. Open details" onClick={() => { select(null); useAtlas.setState({ drawer: !drawer }); }}>{items.map((t) => { const v = l[t.k], off = (v - t.b) * t.bad > t.p; return <span key={t.k} className={off ? 'off' : ''}><em>{t.n}</em><b>{t.f(v)}</b><svg viewBox="0 0 92 22" preserveAspectRatio="none" aria-hidden><path d={spark(H, t.k, t.b, t.p)} /></svg></span>; })}</button>;
}
/** The latest consequences, as they happen. */
export function Feed() {
  const state = useAtlas(), w = state.world, list = visibleNews(state).slice(0, 4);
  return <ol className="feed" aria-live="polite">{list.map((n) => <li key={`${n.day}-${n.text}`} className={n.tone}><button disabled={n.area == null && n.passage == null} onClick={() => n.passage != null ? select({ kind: 'passage', passage: n.passage }) : select({ kind: 'area', area: n.area!, iso: w!.areas[n.area!].id, name: w!.areas[n.area!].name })}><time>{Math.floor(n.day)}</time>{n.text}</button></li>)}</ol>;
}
export function Caption() { const c = useAtlas((s) => s.caption); if (!c) return null; return <div className="film"><p key={c.i} role="status">{c.text}</p><div><span aria-hidden>{Array.from({ length: c.n }, (_, i) => <i key={i} className={i <= c.i ? 'done' : ''} />)}</span><button className="text" onClick={endStory}>Leave the story</button></div></div>; }
export function Banner() {
  const { review, riding, rideDetour, sel, caption, world: w } = useAtlas(); if (caption) return null;
  if (review != null) return <div className="banner"><strong>Looking back at day {Math.floor(review)}</strong><button className="solid" onClick={branch}>Change history from here</button><button className="text" onClick={live}>Back to now</button></div>;
  if (riding && sel?.kind === 'ship') {
    const track = getGlobe()?.ships.tracks[sel.id], v = track?.v;
    const detour = rideDetour && rideDetour.track === track ? rideDetour : null;
    return <div className="banner voyage">
      <strong>{v ? `${w!.gateways[v.from].name} → ${w!.gateways[v.to].name}` : 'Riding along'}
        <span>Simulation{detour && ` · +${detour.extraDays.toFixed(1)} days via the Cape`}</span>
      </strong>
      <em>Drag to look around, scroll to move closer</em>
      <button className="solid" onClick={stepOff}>{detour ? 'Back to route' : 'Step off'}</button>
    </div>;
  }
  return null;
}
