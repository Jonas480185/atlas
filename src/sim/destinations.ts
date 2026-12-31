import type { World } from './data';

export interface PortLink { port: number; tonnes: number }
export interface Catchment { total: number; links: PortLink[] }

/** Annual cargo assigned to each destination by the undisturbed router.
 * Count a flow once per passage, even if several edges carry that bit.
 * Rankings are independent of the number of ships rendered by the client. */
export function destinations(w: World, masks: Uint32Array): Catchment[] {
  const sums = w.net.passages.map(() => new Float64Array(w.gateways.length));
  const { t, d } = w.flows;
  for (let i = 0; i < w.nFlows; i++) {
    for (let bits = masks[i], gate = 0; bits; bits >>>= 1, gate++) {
      if (bits & 1) sums[gate][d[i]] += t[i];
    }
  }
  return sums.map(ports => ({
    total: ports.reduce((sum, tonnes) => sum + tonnes, 0),
    links: Array.from(ports, (tonnes, port) => ({ port, tonnes })).filter(p => p.tonnes > 0)
      .sort((a, b) => b.tonnes - a.tonnes || a.port - b.port).slice(0, 6),
  }));
}
