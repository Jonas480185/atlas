import type { World } from '../sim/data';
import type { NewEvent } from '../sim/events';

export interface Scenario { id: string; name: string; note: string; view: { lon: number; lat: number; dist: number }; events: (w: World) => NewEvent[] }
const pass = (w: World, id: string) => w.net.passages.findIndex((p) => p.id === id), area = (w: World, id: string) => w.areas.findIndex((a) => a.id === id);
export const closePassage = (w: World, id: string, severity: number, duration: number | null, label?: string): NewEvent => {
  const p = pass(w, id), n = w.net.passages[p].name; return { kind: 'passage', passage: p, severity, duration, label: label ?? (severity >= 0.97 ? `${n} closed` : `${n} at ${Math.round((1 - severity) * 100)}% capacity`) };
};
export const SCENARIOS: Scenario[] = [
  { id: 'suez', name: 'Suez Canal closed', note: '90 days', view: { lon: 40, lat: 6, dist: 3.5 }, events: (w) => [closePassage(w, 'suez', 1, 90)] },
  { id: 'evergiven', name: 'Suez blocked by a grounding', note: '6 days, as in March 2021', view: { lon: 34, lat: 27, dist: 1.42 }, events: (w) => [closePassage(w, 'suez', 1, 6, 'Suez Canal blocked by a grounded ship')] },
  { id: 'redsea', name: 'Red Sea avoided', note: '55% of ships divert, as in 2024', view: { lon: 38, lat: 4, dist: 3.5 }, events: (w) => [closePassage(w, 'mandeb', 0.55, null, 'Attacks in the Red Sea')] },
  { id: 'hormuz', name: 'Strait of Hormuz shut', note: '95% of traffic stops, as in 2026', view: { lon: 57, lat: 22, dist: 1.75 }, events: (w) => [closePassage(w, 'hormuz', 0.95, null, 'Strait of Hormuz shut')] },
  { id: 'panama', name: 'Panama Canal drought', note: '45% fewer slots for 180 days', view: { lon: -80, lat: 8, dist: 2.6 }, events: (w) => [closePassage(w, 'panama', 0.45, 180, 'Drought in the Panama Canal')] },
  { id: 'malacca', name: 'Strait of Malacca closed', note: '60 days', view: { lon: 105, lat: 2, dist: 1.9 }, events: (w) => [closePassage(w, 'malacca', 1, 60)] },
  { id: 'taiwan', name: 'Taiwan blockaded', note: '120 days; strait avoided', view: { lon: 121, lat: 22, dist: 1.8 }, events: (w) => [{ kind: 'blockade', area: area(w, 'TWN'), severity: 1, duration: 120, label: 'Blockade of Taiwan' }, closePassage(w, 'taiwan', 0.9, 120, 'Taiwan Strait avoided')] },
  { id: 'tariff', name: 'US and China trade tariffs', note: '60% both ways, open-ended', view: { lon: 172, lat: 28, dist: 4 }, events: (w) => { const u = area(w, 'USA'), c = area(w, 'CHN'); return [{ kind: 'tariff', from: [c], to: [u], severity: 0.6, duration: null, label: 'US tariff of 60% on China' }, { kind: 'tariff', from: [u], to: [c], severity: 0.6, duration: null, label: 'China tariff of 60% on the US' }]; } },
  { id: 'lockdown', name: 'Lockdown in China', note: 'output down 25% for 45 days', view: { lon: 112, lat: 28, dist: 2.2 }, events: (w) => [{ kind: 'output', area: area(w, 'CHN'), severity: 0.25, duration: 45, label: 'Lockdown in China' }] },
];
