/** Reproduce the Suez case from the same world and event used by the globe. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { Engine } from '../src/sim/engine';
import { loadWorld } from '../src/sim/nodeWorld';
import { closePassage } from '../src/ui/scenarios';
import { arrivalChart } from './suez-chart';

const world = loadWorld();
const { R, S, G } = world;
const start = 5, end = 120;
const durations = [0, 6, 90] as const;

function run(days: number) {
  const sim = new Engine(world, 4200);
  const { eco } = sim;
  const rows = [];
  let normal = 0;
  for (let k = 0; k < R * S; k++) if (k % S < G) normal += eco.imp0[k];
  assert(normal > 0);

  for (let day = 1; day <= end; day++) {
    // At the start of the step, the domestic slots still hold yesterday's dispatches.
    const before = eco.stock.slice(), domestic = eco.ship.slice(0, R * S);
    sim.advance(1);
    const { world: totals, rate } = sim.snapshot();

    // Cross-check today's cleared imports by reconstructing them from inventory.
    let received = 0;
    for (let k = 0; k < R * S; k++) {
      if (k % S < G) received += eco.stock[k] - before[k] + eco.use[k] - domestic[k];
    }
    assert(Math.abs(received / normal - totals.arrivals) < 1e-6, `Inventory mismatch on day ${day}, closure ${days}`);

    // The trade index includes services. Use only cross-border goods on both sides.
    let sent = 0;
    for (let i = R * S; i < eco.n; i++) if (eco.ps[i] < G) sent += eco.ship[i];
    rows.push({ days, day, sent: sent / normal, cleared: totals.arrivals, trade: totals.trade, freight: rate[0] });
    if (day === start && days > 0) sim.add(closePassage(world, 'suez', 1, days));
  }
  return rows;
}

function publish(name: string, value: string) {
  const file = new URL(`../docs/${name}`, import.meta.url);
  if (process.argv.includes('--write')) writeFileSync(file, value);
  else assert(readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === value,
    `docs/${name} is stale. Review the model, then run npm run case:suez -- --write to regenerate.`);
}

const runs = durations.map(run);
const index = (ratio: number) => (ratio * 100).toFixed(4);
const csv = runs.flat().map(({ days, day, sent, cleared, trade, freight }) =>
  [days, day, index(sent), index(cleared), index(trade), index(freight)].join(','));
const header = 'closure_days,day,goods_sent,goods_cleared,trade_including_services,container_rate';
publish('suez.csv', [header, ...csv, ''].join('\n'));
publish('suez.svg', arrivalChart(runs[2]));

console.log('World indices · 100 = normal · event after day 5');
console.table(runs.map(rows => {
  const low = rows.reduce((a, b) => a.cleared <= b.cleared ? a : b);
  const sample = rows.find(row => row.day === 27)!;
  return {
    'Closure (days)': sample.days,
    'Sent (day 27)': index(sample.sent),
    'Cleared (day 27)': index(sample.cleared),
    'Incl. services (day 27)': index(sample.trade),
    'Low (day)': sample.days ? low.day : '–',
    'Cleared at low': index(low.cleared),
    'Mean cleared': index(rows.reduce((sum, row) => sum + row.cleared, 0) / rows.length),
  };
}));
console.log(`Checked ${csv.length} daily inventory balances.`);
