/** Replays documented disruptions and prints simulated against observed figures. */
import { writeFileSync } from 'node:fs';
import { loadWorld } from '../src/sim/nodeWorld';
import { Engine } from '../src/sim/engine';
const w = loadWorld(), P = (id: string) => w.net.passages.findIndex((p) => p.id === id);
const obs = (n: string, a: number, b: number) => { const h = w.portwatch[n], m = (x: number, y: number) => { const v = h.n.filter((_, k) => h.ym[k] >= x && h.ym[k] <= y); return v.reduce((s, q) => s + q, 0) / v.length; }; return m(a, b) / m(202301, 202310); };
const rows: [string, string, string][] = [];
{ const e = new Engine(w, 800); e.advance(5); e.add({ kind: 'passage', label: '', passage: P('mandeb'), severity: 0.55, duration: null }); let peak = 0; const at: number[] = [];
  for (let d = 0; d < 330; d++) { e.advance(1); peak = Math.max(peak, e.eco.rate[0]); if (d === 180) at.push(e.eco.worldCPI()); } const r = (id: string) => e.freight.passMt[P(id)] / e.freight.passMt0[P(id)];
  rows.push(['Red Sea 2024, Suez traffic, × normal', r('suez').toFixed(2), obs('Suez Canal', 202402, 202412).toFixed(2)], ['Red Sea 2024, traffic round the Cape, × normal', r('good_hope').toFixed(2), obs('Cape of Good Hope', 202402, 202412).toFixed(2)], ['Red Sea 2024, peak container rate, × normal', peak.toFixed(2), '2 to 3.5']); }
{ // the fleet is a sample, so one run is noisy: average over twelve starting days
  const r: number[] = []; for (let s = 0; s < 12; s++) { const e = new Engine(w); e.advance(5 + 4 * s); e.add({ kind: 'passage', label: '', passage: P('suez'), severity: 1, duration: 6 }); let q = 0; for (let d = 0; d < 24; d++) { e.advance(0.25); q = Math.max(q, e.fleet.waiting * e.fleet.perMarker); } r.push(q); }
  const m = r.reduce((a, b) => a + b) / r.length, sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)); rows.push(['Suez grounding 2021, ships queued, 12 runs', `${m.toFixed(0)} ± ${sd.toFixed(0)}`, '370 to 420']); }
{ const e = new Engine(w, 800); e.advance(5); const s = 1 - obs('Strait of Hormuz', 202604, 202610); e.add({ kind: 'passage', label: '', passage: P('hormuz'), severity: Math.min(0.96, s), duration: null }); const m = [0, 0, 0]; for (let d = 0; d < 60; d++) { e.advance(1); m[Math.floor(d / 30)] += e.eco.worldPrice[1] / 30; }
  rows.push(['Hormuz 2026, energy price in month 1, × normal', m[0].toFixed(2), '1.45'], ['Hormuz 2026, energy price in month 2, × normal', m[1].toFixed(2), '1.65']); }
const table = rows.map(([check, simulated, observed]) => ({ check, simulated, observed }));
console.table(table); writeFileSync(new URL('../src/ui/validation.json', import.meta.url), JSON.stringify(table, null, 1) + '\n'); // shown in the app
