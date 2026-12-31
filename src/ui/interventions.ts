import type { Target, Tool } from '../globe/Globe';
import type { World } from '../sim/data';
import type { NewEvent, SimEvent } from '../sim/events';

export type Place = Pick<Target, 'i' | 'name' | 'kind'>;
export interface Settings { severity: number; duration: number | null }
type Action = Settings & {
  id: Tool; name: string; short: string; target: Place['kind']; input: string;
};

export const TOOLS: Action[] = [
  { id: 'passage', name: 'Close a strait', short: 'Strait', target: 'passage', input: 'Traffic stopped', severity: 1, duration: 60 },
  { id: 'port', name: 'Close a port', short: 'Port', target: 'port', input: 'Traffic stopped', severity: 1, duration: 21 },
  { id: 'blockade', name: 'Blockade', short: 'Blockade', target: 'area', input: 'Blockade strength', severity: 1, duration: 60 },
  { id: 'lockdown', name: 'Lockdown', short: 'Lockdown', target: 'area', input: 'Capacity cut', severity: .3, duration: 45 },
  { id: 'tariff', name: 'Raise tariffs', short: 'Tariff', target: 'area', input: 'Import tariff', severity: .5, duration: null },
];

export function targets(w: World, kind: Place['kind']): Place[] {
  const list = kind === 'passage' ? w.net.passages : kind === 'port' ? w.gateways : w.areas.slice(0, -1);
  return list.map(({ name }, i) => ({ kind, name, i })).sort((a, b) => a.name.localeCompare(b.name));
}

export const portTitle = (name: string) => /\bport\b/i.test(name) ? name : `Port of ${name}`;

export function portClosure(gateway: number, name: string, { severity, duration }: Settings): NewEvent {
  return { kind: 'port', gateway, severity, duration, label: restriction(portTitle(name), severity) };
}

/** The map and the keyboard picker must issue the very same intervention. */
export function intervention(tool: Tool, target: Place, first: Place | null, settings: Settings): NewEvent | null {
  const { severity, duration } = settings;
  const { name, i } = target;
  if (target.kind !== TOOLS.find(t => t.id === tool)?.target) return null;
  const common = { severity, duration };
  switch (tool) {
    case 'passage': return { ...common, kind: 'passage', passage: i, label: restriction(name, severity) };
    case 'port': return portClosure(i, name, common);
    case 'blockade': return { ...common, kind: 'blockade', area: i, label: `Blockade of ${name}` };
    case 'lockdown': return { ...common, kind: 'output', area: i, label: `Lockdown in ${name}` };
    case 'tariff': return first?.kind === 'area' && first.i !== i
      ? { ...common, kind: 'tariff', from: [i], to: [first.i], label: `${first.name} tariff of ${Math.round(100 * severity)}% on ${name}` }
      : null;
  }
}

function restriction(name: string, severity: number) {
  return severity === 1 ? `${name} closed` : `${name} at ${Math.round(100 * (1 - severity))}% capacity`;
}

/** Preserve the log's description at the time of the action. Active labels
 * must follow changes to the strength dial, even on a preset scenario. */
export function activeName(w: World, event: SimEvent): string {
  const { severity, passage, gateway, kind, from, to, sector, area, label } = event;
  if (passage != null) return restriction(w.net.passages[passage].name, severity);
  if (gateway != null) return restriction(portTitle(w.gateways[gateway].name), severity);
  if (kind === 'tariff' && from && to) return `${w.areas[to[0]].name} tariff on ${w.areas[from[0]].name}`;
  if (kind === 'output' && area != null && !label.startsWith('Lockdown')) {
    return `${w.areas[area].name} ${sector != null ? w.sectors[sector].toLowerCase() + ' ' : ''}capacity cut`;
  }
  return label;
}

export const daysLeft = (e: SimEvent, day: number) =>
  e.duration == null ? null : Math.max(0, Math.ceil(e.start + e.duration - day));

/** A preset can share a target with a custom action, or one part of a
 * two-way tariff can have ended. Never apply the surviving part twice. */
export function planScenario(events: NewEvent[], active: SimEvent[]) {
  const missing: NewEvent[] = [];
  for (const e of events) {
    const matches = active.filter(a =>
      a.kind === e.kind && a.passage === e.passage && a.gateway === e.gateway &&
      a.area === e.area && a.sector === e.sector &&
      a.from?.join() === e.from?.join() && a.to?.join() === e.to?.join());
    if (!matches.length) missing.push(e);
    else if (matches.length > 1 || matches[0].duration !== e.duration ||
      Math.abs(matches[0].severity - e.severity) > 1e-6) {
      return { status: 'custom' as const, missing: [] };
    }
  }
  const status = missing.length === 0 ? 'active' : missing.length < events.length ? 'partial' : 'ready';
  return { status, missing } as const;
}
