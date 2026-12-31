import type { World } from './data';

export interface PortLink {
  port: number;
  tonnes: number;
  /** Fraction of all inbound sea cargo assigned to this port using the passage. */
  reliance: number;
}
export interface Catchment {
  total: number;
  count: number;
  links: PortLink[];
  dependent: PortLink[];
}

/** Each flow counts once per passage even if several edges carry that bit.
 * Inbound totals also include flows that use no monitored passage at all.
 * Only the two top-six rankings cross the worker boundary. */
export function destinations(w: World, masks: Uint32Array): Catchment[] {
  const sums = w.net.passages.map(() => new Float64Array(w.gateways.length));
  const inbound = new Float64Array(w.gateways.length);
  const { t, d } = w.flows;
  for (let i = 0; i < w.nFlows; i++) {
    inbound[d[i]] += t[i];
    for (let bits = masks[i], gate = 0; bits; bits >>>= 1, gate++) {
      if (bits & 1) sums[gate][d[i]] += t[i];
    }
  }
  return sums.map(ports => {
    const rows: PortLink[] = [];
    ports.forEach((tonnes, port) => {
      if (tonnes > 0) rows.push({ port, tonnes, reliance: tonnes / inbound[port] });
    });
    const byVolume = (a: PortLink, b: PortLink) => b.tonnes - a.tonnes || a.port - b.port;
    return {
      total: ports.reduce((sum, tonnes) => sum + tonnes, 0),
      count: rows.length,
      links: rows.sort(byVolume).slice(0, 6),
      dependent: rows.sort((a, b) => b.reliance - a.reliance || byVolume(a, b)).slice(0, 6),
    };
  });
}
