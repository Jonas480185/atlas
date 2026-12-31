import { Vector3, Vector4 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Fairway } from '../src/globe/fairways';
import { Harbours } from '../src/globe/harbours';
import { toXYZ, type World } from '../src/sim/data';

const point = (lon: number, lat: number) => new Vector3().fromArray(toXYZ(lon, lat, [0,0,0]));

describe('canal views', () => {
  it.each([
    ['Suez', 32.31, 30.7, 32.36, 30.35],
    ['Panama', -79.875, 9.325, -79.68, 9.1],
  ] as const)('keeps both directions inside the %s tile', (_, lon, lat, endLon, endLat) => {
    const start = point(lon, lat), end = point(endLon, endLat);
    const across = start.clone().cross(end).normalize();
    const middle = start.clone().lerp(end, .5).normalize();
    const offset = middle.clone().addScaledVector(across, .0011).normalize();
    const channel = new Fairway();
    for (const sign of [-1, 1]) {
      const d = end.clone().sub(start).normalize().multiplyScalar(sign);
      expect(channel.align(offset.x,offset.y,offset.z,d.x,d.y,d.z)).toBe(true);
      const { position, forward } = channel;
      expect(position.length()).toBeCloseTo(1);
      expect(forward.dot(d)).toBeGreaterThan(.99);
      expect(forward.dot(position)).toBeCloseTo(0);
      expect(position.dot(across)*sign).toBeLessThan(0);
      // The visible strip is 0.045 degrees across. Allow the ship half its beam.
      expect(Math.abs(position.dot(across)) + .00011).toBeLessThan(.0225*Math.PI/180);
    }
  });

  it('leaves nearby traffic crossing the channel direction alone', () => {
    const p = point(32.32, 30.6), east = new Vector3(p.z,0,-p.x).normalize();
    expect(new Fairway().align(p.x,p.y,p.z,east.x,east.y,east.z)).toBe(false);
  });
});

describe('terminal operations', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function terminal(calm: boolean) {
    const world = { gateways: [{ area: 4, calls: 70000, w: [1, 0] }] } as World;
    const port = new Harbours(world, {
      uShore: { value: null }, uShoreK: { value: 0 }, uDeck: { value: new Vector3() },
      uQuay: { value: new Vector4() }, uPort: { value: new Vector4() },
    }, 1, calm);
    vi.stubGlobal('fetch', async (url: string) => url.endsWith('places.json')
      ? Response.json({ ports: [[0,0,0]], cities: [] }) : new Response(null, { status: 404 }));
    await port.load('/');
    const tick = (dt: number) => port.update(dt, new Vector3(0,0,1.005), .005, .0011, { lon: 0, lat: 0 });
    tick(.5);
    return { port, tick, park: port.u.uPark, work: port.u.uWork };
  }
  const closure = { id: 1, start: 0, duration: 2, kind: 'port', gateway: 0, severity: 1, label: 'Closed' } as const;

  it('parks cranes and halts handling until all overlapping closures expire', async () => {
    const { port, tick, park, work } = await terminal(false);
    const before = work.value;
    expect(before).toBeGreaterThan(0);
    port.set([closure]);
    tick(.5);
    expect(park.value).toBeGreaterThan(0);
    expect(park.value).toBeLessThan(1);
    port.set([{ ...closure, id: 2, kind: 'blockade', area: 4, gateway: undefined }, { ...closure, severity: .4 }]);
    tick(1);
    expect(park.value).toBe(1);
    expect(work.value).toBe(before);
    port.set([]);
    tick(1.3);
    expect(park.value).toBe(0);
    expect(work.value).toBeGreaterThan(before);
  });

  it('shows the parked state immediately when reduced motion is enabled', async () => {
    const { port, tick, park, work } = await terminal(true);
    port.set([closure]);
    tick(.01);
    expect(park.value).toBe(1);
    expect(work.value).toBe(0);
  });
});
