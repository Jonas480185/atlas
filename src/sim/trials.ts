import type { World } from './data';
import { Engine, type Snapshot, type Voyage } from './engine';
import type { NewEvent } from './events';

/** Every alternative starts with the same seeded fleet and the same full
 * pipeline on day zero. Numbers are from the model, never a case script. */
export const choices = {
  suez: [6, 20, 90],
  hormuz: [50, 75, 95],
  china: [15, 45, 90],
} as const;
export type CaseId = keyof typeof choices;
export interface Experiment { id: CaseId; value: number }
export const HORIZON = 60;
// Queue positions depend on the sampled fleet. Use one sample on all
// devices for repeatable comparisons, independent of free-globe quality.
export const CASE_FLEET = 4200;

export function intervention(w: World, { id, value }: Experiment): NewEvent {
  if (!(choices[id] as readonly number[]).includes(value)) throw new Error('Unknown scenario setting');
  if (id === 'china') {
    const area = w.areas.findIndex(a => a.id === 'CHN');
    return { kind: 'output', area, severity: .25, duration: value, label: 'China capacity cut' };
  }
  const passage = w.net.passages.findIndex(p => p.id === id);
  if (id === 'suez') return { kind: 'passage', passage, severity: 1, duration: value, label: 'Suez Canal closed' };
  return { kind: 'passage', passage, severity: value / 100, duration: null, label: 'Hormuz traffic restricted' };
}

/** Daily indices relative to an undisturbed day. "local" is the index
 * pictured at the quay. "other" is the paired indicator in the chart. */
export interface Observation {
  day: number;
  local: number;
  other: number;
  imports: number;
  output: number;
  waiting: number;
  diverted: number;
  docked: Voyage[];
  origin?: Voyage[];
}
export interface Trial extends Experiment {
  original: Voyage;
  /** The subject's instructions, including any later release from anchor.
   * Never include a second sailing by the same vessel. */
  course: { day: number; ship: Voyage }[];
  sea: { snapshot: Snapshot; voyages: Voyage[]; edge: Float32Array; perMarker: number };
  /** First quarter-day tick at the berth, if the original voyage arrived. */
  berth: { day: number; docked: Voyage[] } | null;
  days: Observation[];
  low: number;
  high: number;
}

/** Find a representative ship by route, class and remaining time. Do this
 * BEFORE the shock so changing a choice never cherry-picks another ship. */
function subject(e: Engine, id: CaseId) {
  const [from, to, cls, left] = {
    suez: ['Shanghai', 'Rotterdam', 0, 15],
    hormuz: ['Hamad', 'Karachi', 2, 3],
    china: ['Guangzhou', 'Los Angeles-Long Beach', 0, 5],
  }[id] as [string, string, number, number];
  const ports = e.w.gateways;
  let rank = Infinity, best = -1;
  for (const s of e.fleet.ships) {
    if (!s.laden || s.cls !== cls || ports[s.from].name !== from || ports[s.to].name !== to) continue;
    const score = Math.abs(s.eta - left);
    if (score < rank) { best = s.id; rank = score; }
  }
  if (best < 0) throw new Error('This sailing is missing from the fleet');
  return e.fleet.voyage(best);
}

/** Yield between batches so an obsolete request can release its engine.
 * Keep just one ocean frame. All other views need only the vessels at one
 * port, cutting tens of thousands of unnecessary voyage messages per run. */
export function* simulateTrial(w: World, ships: number, experiment: Experiment): Generator<void, Trial> {
  const { id } = experiment, event = intervention(w, experiment);
  const e = new Engine(w, ships), original = subject(e, id);
  const dest = w.gateways[original.to].area;
  const route = id === 'china' ? e.eco.goodsRoute(w.gateways[original.from].area, dest) : null;
  const atQuay = (port = original.to) => e.fleet.ships.filter(s => s.to === port && !s.nodes.length)
    .map(s => e.fleet.voyage(s.id));
  const seaDay = id === 'china' ? 2.5 : 5.5;
  let sea: Trial['sea'] | undefined, berth: Trial['berth'] = null;
  const days: Observation[] = [];
  let low = 0, high = 0;
  yield;
  e.add(event);
  const course: Trial['course'] = [{ day: 0, ship: e.fleet.voyage(original.id) }];
  e.fleet.dirty.delete(original.id);
  yield;
  for (let day = 0; day <= HORIZON; day++) {
    // Read before step() consumes this day's delivery slot.
    const due = day > 0 ? route?.dueTomorrow() : 1;
    while (e.time < day) {
      e.advance(.25);
      const s = e.fleet.ships[original.id];
      if (!berth && !s.nodes.length && s.to === original.to && s.departed === original.departed) {
        berth = { day: e.time, docked: atQuay() };
      }
      if (!berth && e.fleet.dirty.delete(original.id)) {
        course.push({ day: e.time, ship: e.fleet.voyage(original.id) });
      }
      if (e.time === seaDay) {
        if (!s.nodes.length || s.departed !== original.departed) throw new Error('Voyage ended before the observation');
        sea = {
          snapshot: e.snapshot(), voyages: e.fleet.ships.map(q => e.fleet.voyage(q.id)),
          edge: e.freight.edgeLoad.slice(), perMarker: e.fleet.perMarker,
        };
      }
    }
    const { waiting, rerouted } = e.fleet.atSea(day);
    const imports = e.eco.arrivalsByArea[dest];
    const local = route ? due! : id === 'hormuz' ? e.eco.cover(dest, 1) : imports;
    const other = route ? route.shipped() : id === 'hormuz' ? e.eco.worldPrice[1] : e.eco.rate[0];
    days.push({ day, local, other, imports, output: e.eco.gdp[dest], waiting, diverted: rerouted, docked: atQuay(),
      origin: route ? atQuay(original.from) : undefined });
    if (local < days[low].local) low = day;
    if (other > days[high].other) high = day;
    if (day % 5 === 0) yield;
  }
  if (!sea) throw new Error('Missing observation');
  return { ...experiment, original, course, sea, berth, days, low, high };
}
