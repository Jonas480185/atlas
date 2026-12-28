/** Loads the baked baseline. Works in the browser, in a worker and in Node (tests). */
export interface Area { id: string; name: string; lon: number; lat: number; pop: number }
export interface Gateway { name: string; iso: string; area: number; lon: number; lat: number; node: number; calls: number; w: number[] }
export interface Passage { id: string; name: string; pw: string; lon: number; lat: number }
export interface World {
  year: number; sectors: string[]; nGoods: number; classes: string[]; areas: Area[]; areaOf: Record<string, number>;
  gateways: Gateway[]; sectorClass: number[][]; tonnesPerK: number[]; nFlows: number;
  portwatch: Record<string, { ym: number[]; n: number[]; cap: number[] }>;
  R: number; S: number; G: number; C: number;
  /** trade [o,d,s], $M per year */ T: Float32Array;
  /** input use [d,s,j] */ U: Float32Array;
  /** final use, of which households [d,s] */ FD: Float32Array; FH: Float32Array;
  /** output and value added [d,j] */ X: Float32Array; VA: Float32Array;
  /** share of trade moving by sea [o,d,c] */ sea: Float32Array;
  flows: { o: Int32Array; d: Int32Array; ao: Int32Array; ad: Int32Array; c: Int32Array; t: Float32Array; v: Float32Array };
  net: { n: number; lonlat: Float32Array; xyz: Float32Array; edges: Int32Array; km: Float32Array; mask: Uint32Array; passages: Passage[] };
}

export interface RawFiles { world: any; network: any; trade: ArrayBuffer; economy: ArrayBuffer; flows: ArrayBuffer; sea: ArrayBuffer }

export function assemble(f: RawFiles): World {
  const w = f.world, R = w.areas.length, S = w.sectors.length, G = w.nGoods, C = w.classes.length;
  const e = new Float32Array(f.economy);
  let p = 0;
  const take = (n: number) => e.subarray(p, (p += n));
  const U = take(R * S * S), FD = take(R * S), FH = take(R * S), X = take(R * S), VA = take(R * S);
  const n = w.nFlows, fi = new Int32Array(f.flows), ff = new Float32Array(f.flows);
  const flows = {
    o: fi.subarray(0, n), d: fi.subarray(n, 2 * n), ao: fi.subarray(2 * n, 3 * n), ad: fi.subarray(3 * n, 4 * n), c: fi.subarray(4 * n, 5 * n),
    t: ff.subarray(5 * n, 6 * n), v: ff.subarray(6 * n, 7 * n),
  };
  const N = f.network.nodes.length / 2, lonlat = Float32Array.from(f.network.nodes), xyz = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) toXYZ(lonlat[2 * i], lonlat[2 * i + 1], xyz, 3 * i);
  return {
    ...w, R, S, G, C, T: new Float32Array(f.trade), U, FD, FH, X, VA, sea: new Float32Array(f.sea), flows,
    net: { n: N, lonlat, xyz, edges: Int32Array.from(f.network.edges), km: Float32Array.from(f.network.km), mask: Uint32Array.from(f.network.mask), passages: f.network.passages },
  };
}

/** Right-handed, y up, lon 0 on +z. Shared by routing and rendering. */
export function toXYZ(lon: number, lat: number, out: Float32Array | number[], o = 0) {
  const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180, c = Math.cos(b);
  out[o] = c * Math.sin(a); out[o + 1] = Math.sin(b); out[o + 2] = c * Math.cos(a);
  return out;
}

export async function fetchWorld(base: string): Promise<World> {
  const get = async (n: string, bin: boolean) => {
    const r = await fetch(`${base}data/${n}`);
    if (!r.ok) throw new Error(`Could not load ${n} (${r.status})`);
    return bin ? r.arrayBuffer() : r.json();
  };
  const [world, network, trade, economy, flows, sea] = await Promise.all([
    get('world.json', false), get('network.json', false), get('trade.bin', true), get('economy.bin', true), get('flows.bin', true), get('seashare.bin', true)]);
  return assemble({ world, network, trade, economy, flows, sea });
}
