/** Historical comparisons. See docs/MODEL.md for dates, sources and limitations. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { Engine } from '../src/sim/engine';
import { loadWorld } from '../src/sim/nodeWorld';
import { closePassage, SCENARIOS } from '../src/ui/scenarios';

const world = loadWorld();
const rows: { check: string; simulated: string; observed: string }[] = [];
const mean = (v: number[]) => v.reduce((sum, n) => sum + n, 0) / v.length;

function transits(id: string, from: number, to: number) {
  const passage = world.net.passages.find(p => p.id === id)!;
  const { ym, n } = world.portwatch[passage.pw];
  const months = n.filter((_, i) => ym[i] >= from && ym[i] <= to);
  assert(months.length > 0, `Missing PortWatch counts for ${id}`);
  return mean(months) / mean(n.filter((_, i) => ym[i] >= 202301 && ym[i] <= 202310));
}

function redSea() {
  const sim = new Engine(world, 800);
  sim.advance(5);
  sim.add(SCENARIOS.find(s => s.id === 'redsea')!.events(world)[0]);
  let peak = 0;
  for (let d = 0; d < 330; d++) {
    sim.advance(1);
    peak = Math.max(peak, sim.eco.rate[0]);
  }
  // PortWatch n counts transits. passMt measures cargo tonnes instead.
  const { passLoad, passLoad0 } = sim.freight;
  for (const [id, label] of [['suez', 'Suez'], ['good_hope', 'Cape']]) {
    const i = world.net.passages.findIndex(p => p.id === id);
    rows.push({
      check: `Red Sea 2024, ${label} transits, × normal`,
      simulated: (passLoad[i] / passLoad0[i]).toFixed(2),
      observed: transits(id, 202402, 202412).toFixed(2),
    });
  }
  rows.push({ check: 'Red Sea 2024, peak container rate, × normal', simulated: peak.toFixed(2), observed: '2.22 / 3.5' });
}

function grounding() {
  const peaks: number[] = [];
  for (let run = 0; run < 12; run++) {
    const sim = new Engine(world);
    sim.advance(5 + 4 * run);
    sim.add(closePassage(world, 'suez', 1, 6));
    let peak = 0;
    for (let step = 0; step < 24; step++) {
      sim.advance(0.25);
      peak = Math.max(peak, sim.fleet.waiting * sim.fleet.perMarker);
    }
    peaks.push(peak);
  }
  const m = mean(peaks);
  const sd = Math.sqrt(peaks.reduce((sum, v) => sum + (v - m) ** 2, 0) / (peaks.length - 1));
  rows.push({
    check: 'Suez 2021, peak queue, 12 runs',
    simulated: `${m.toFixed(0)} ± ${sd.toFixed(0)}`,
    observed: '369 / 422',
  });
}

function hormuz() {
  const sim = new Engine(world, 800);
  sim.advance(5);
  const severity = Math.min(0.96, 1 - transits('hormuz', 202604, 202610));
  sim.add(closePassage(world, 'hormuz', severity, null));
  // EIA monthly Brent spot prices in USD/barrel. February 2026 is the reference.
  const brent = [70.89, 103.13, 117.29];
  for (const month of [1, 2]) {
    let energy = 0;
    for (let day = 0; day < 30; day++) {
      sim.advance(1);
      energy += sim.eco.worldPrice[1] / 30;
    }
    rows.push({
      check: `Hormuz 2026, energy vs Brent, month ${month}`,
      simulated: energy.toFixed(2),
      observed: (brent[month] / brent[0]).toFixed(2),
    });
  }
}

redSea();
grounding();
hormuz();
console.table(rows);
const file = new URL('../src/ui/validation.json', import.meta.url);
const result = JSON.stringify(rows, null, 1) + '\n';
if (process.argv.includes('--check')) {
  assert(readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === result, 'Review and update the historical comparisons with npm run backtest');
} else {
  writeFileSync(file, result);
}
