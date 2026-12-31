import type { View } from '../globe/controller';
import { fmt } from './charts';
import { closePassage } from './scenarios';
import { addEvents, getGlobe, leave, onStop, removeEvent, reset, ride, select, setLayer, setSpeed, skip, useAtlas, viewTime } from './store';

const S = () => useAtlas.getState(), lane = () => S().lanes.find((l) => l.name === 'Shanghai to Rotterdam')!;
interface Beat { text: () => string; view?: Partial<View>; go?: () => void; hold: number; fly?: number; spin?: number }
const suez = () => S().world!.net.passages.findIndex((p) => p.id === 'suez');
const BEATS: Beat[] = [
  { text: () => `These ships follow ${fmt.n(S().world!.nFlows)} modelled trade flows. What if one canal closes?`, view: { lon: 70, lat: 12, dist: 3.9 }, go: () => { setLayer('output'); setSpeed(1); }, hold: 6.5, fly: 3 },
  { text: () => `${S().pass0[suez()].toFixed(1)} million tonnes pass through the Suez Canal each day in Atlas.`, view: { lon: 33.2, lat: 29.2, dist: 1.17, tilt: 1.02, heading: -18 }, hold: 7, fly: 4.2, spin: 1.6 },
  { text: () => 'Now it closes.', go: () => addEvents([closePassage(S().world!, 'suez', 1, null, 'Suez Canal closed')], false), hold: 5, spin: 1.6 },
  { text: () => 'Ships bound for the canal change course. Watch the route south along Africa.', view: { lon: 42, lat: 14, dist: 1.75, tilt: 0.72, heading: 24 }, go: () => setSpeed(3), hold: 7, fly: 3.2 },
  { text: () => `Rounding the Cape takes the Shanghai to Rotterdam trip from ${fmt.days(lane().days0)} to ${fmt.days(lane().days)} days.`, view: { lon: 20, lat: -30, dist: 1.8, tilt: 0.8, heading: -10 }, hold: 8, fly: 4 },
  { text: () => { const s = S().snap!; return `The longer trip ties up ships. Container rates reach ${fmt.x(s.rate[0])} normal.`; }, go: () => { const g = getGlobe()!, left = (t: (typeof g.ships.tracks)[0]) => t.cum[t.cum.length - 1] - (g.day - t.v.t0) * t.v.speed, P = g.ships.pos, // laden ships off southern Africa; those that set out after the closure count as ordinary voyages
      find = (box: boolean) => g.ships.tracks.findIndex((t, k) => { if (!t || t.v.stop >= 0 || !t.v.laden || (box && t.v.cls !== 0)) return false; const lat = Math.asin(P[3 * k + 1]) * 57.3, lon = Math.atan2(P[3 * k], P[3 * k + 2]) * 57.3; return lat < -24 && lat > -40 && lon > 8 && lon < 48 && left(t) > 2500; }); let i = find(true); if (i < 0) i = find(false); if (i >= 0) ride(i); setSpeed(0.25); }, hold: 10 },
  { text: () => 'Firms draw on inventories until shortages slow production. Magenta shows falling output, teal shows gains.', go: () => { leave(); select(null); setSpeed(3); skip(45); }, view: { lon: 38, lat: 30, dist: 2.35, tilt: 0.75, heading: 0 }, hold: 8, fly: 3.4, spin: 2.2 },
  { text: () => { const w = S().world!, g = S().snap!.gdp; let b = 0; for (let i = 1; i < w.R - 1; i++) if (w.areas[i].pop > 3e6 && g[i] < g[b]) b = i; return `Output in ${w.areas[b].name} is ${fmt.pct(g[b])} from normal. Worldwide the change is ${fmt.pct(S().snap!.world.gdp, 2)}.`; }, hold: 8, spin: 2.2 },
  { text: () => 'The canal opens again. Drag an event onto the globe to test your own scenario.', go: () => { for (const e of S().snap!.events) removeEvent(e.id); setSpeed(3); }, view: { lon: 52, lat: 14, dist: 3.7 }, hold: 8, fly: 4 }];
/** A guided sequence driven by the live model: every figure in the captions is read from the running simulation. */
export async function playStory() {
  let gone = false; const g = getGlobe(); if (!g) return; const stop = () => { if (gone) return; gone = true; onStop(null); g.ctl.spin = 0; if (S().riding) leave(); useAtlas.setState({ caption: null }); }; useAtlas.setState({ tray: false, drawer: false, tool: null }); select(null); reset(); onStop(stop); await wait(900);
  for (let i = 0; i < BEATS.length && !gone; i++) {
    const b = BEATS[i]; b.go?.(); if (b.view) g.ctl.fly(b.view, b.fly); await wait(b.go ? 700 : 100); if (gone) return; const t0 = viewTime(); let last = '';
    while (viewTime() - t0 < b.hold * 1000 && !gone) { const text = b.text(); if (text !== last) { last = text; useAtlas.setState({ caption: { text, i, n: BEATS.length } }); } if (b.spin && viewTime() - t0 > (b.view ? (b.fly ?? 2) * 1000 : 0)) g.ctl.spin = b.spin; await wait(500); } g.ctl.spin = 0;
  }
  stop();
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

