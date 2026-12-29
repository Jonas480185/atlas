import { describe, expect, it, vi } from 'vitest';
import { Vector2, Vector3, Vector4, type Mesh, type InstancedBufferGeometry, type InstancedBufferAttribute } from 'three';
import { Harbours } from '../src/globe/harbours';
import { Vessels } from '../src/globe/vessels';
import { toXYZ, type World } from '../src/sim/data';
import type { Voyage } from '../src/sim/ships';

describe('ships at the quay', () => {
  it.each([2, 3, 4])('keeps %i berths apart and puts the tracked arrival near the centre', n => {
    const slots = Array.from({ length: n }, (_, i) => Harbours.offset(n, i));
    expect(Math.abs(slots[0])).toBeLessThan(.57);
    for (const x of slots) {
      expect(Math.abs(x)).toBeLessThan(n * .56);
      expect(slots.filter(y => Math.abs(x - y) < 1)).toHaveLength(1);
    }
  });

  it('can pick a moored ship near the water without corrupting the free fleet', () => {
    const world = { net: { xyz: toXYZ(35, 0, new Float32Array(3)) } } as World;
    const eye = new Vector3(0, .003, 1.001), fleet = new Vessels(world, new Vector2(), eye, 3, {});
    const dock = (id: number, cls: number): Voyage => ({ id, cls, lon: 0, lat: 0, nodes: [],
      from: 6, to: 6, status: 0, departed: 2, t0: 8, stop: 0, resume: 10, speed: 500, eta: 10, flow: 4, laden: true });
    const live = { ...dock(0, 3), nodes: [0] };
    fleet.set([live], 1);
    const original = fleet.tracks[0];
    fleet.preview([dock(0, 1), dock(1, 1), dock(2, 0)]);
    fleet.model = 1;
    fleet.len = .0011;
    fleet.alongside = 2;
    fleet.berth = (_, q, len, p, d) => {
      p.set(q * 1.12 * len, 0, 1).normalize();
      d.set(1, 0, 0);
      return q < 2;
    };
    fleet.update(8, 0);
    expect(fleet.unloading.get(6)).toBe(1);
    expect(fleet.fittings.get(6)).toBe(1 << 4);
    expect([...fleet.rendered.keys()]).toEqual([2, 1]);
    expect(fleet.pickHull(eye, new Vector3(0,0,1.00035).sub(eye).normalize())).toBe(2);
    expect(fleet.pickHull(eye, new Vector3(0,1,0))).toBe(-1);
    const landed = new Vector3().fromArray(fleet.pos,6);
    const gap = (t: number) => {
      fleet.mooring = t;
      fleet.update(8, 0);
      return new Vector3().fromArray(fleet.pos,6).distanceTo(landed);
    };
    expect(gap(0)).toBeGreaterThan(gap(.5));
    expect(gap(.5)).toBeGreaterThan(gap(.9));
    expect(fleet.unloading.size).toBe(0);
    expect(gap(1)).toBe(0);
    expect(fleet.unloading.get(6)).toBe(1);
    fleet.alongside = -1;
    fleet.focusPort = 6;
    fleet.missingClass = 2;
    fleet.preview([]);
    fleet.update(8,0);
    expect(fleet.hulls.n[2]).toBe(1);
    expect(fleet.rendered.size).toBe(0);
    expect(fleet.tracks.length).toBe(0);
    expect(fleet.unloading.size).toBe(0);
    fleet.missingClass = fleet.focusPort = -1;
    const displayed = dock(0,1);
    fleet.preview([displayed]);
    // A final worker message may already be on the way when we pause.
    const arrival = dock(0, 3);
    fleet.set([arrival], 8);
    expect(fleet.tracks[0].v).toBe(displayed);
    fleet.preview([{ ...dock(2, 0), laden: false }]);
    fleet.update(8,0);
    expect(fleet.unloading.size).toBe(0);
    expect(fleet.fittings.size).toBe(0);
    fleet.preview(null);
    expect(fleet.tracks[0].v).toBe(arrival);
    fleet.replay(2);
    fleet.update(2, 1);
    expect(fleet.unloading.size).toBe(0);
    expect(fleet.tracks).toEqual([original]);
    expect(fleet.tracks[0].v).toBe(live);
  });

  it('uses the same quay and instance buffers during a comparison, then restores the free port', async () => {
    const world = { gateways: [{ w: [1,.12], calls: 34000 }] } as unknown as World;
    const port = new Harbours(world, { uPort: { value: new Vector4() }, uQuay: { value: new Vector4() },
      uDeck: { value: new Vector3() }, uLift: { value: new Vector4(-1,0,0,0) }, uShoreK: { value: 0 }, uShore: { value: null } }, 1, false);
    vi.stubGlobal('fetch', async (file: string) => file.endsWith('.json')
      ? Response.json({ ports: [[0,0,180]], cities: [] }) : new Response(null,{ status: 404 }));
    try {
      await port.load('/');
      const view = port.frame(0,'yard',false)!;
      const draw = () => port.update(.15,new Vector3(0,0,1.001),.001,.0011,view);
      const geometry = (port.group.children[0] as Mesh<InstancedBufferGeometry>).geometry;
      draw();
      const original = geometry.instanceCount;
      const gantries = (port.group.children[4] as Mesh<InstancedBufferGeometry>).geometry;
      const running = () => Array.from({length: gantries.instanceCount},(_,i) => gantries.attributes.s.getW(i))
        .filter(x => x>0).length;
      port.operate(new Map([[0,1]]));
      expect(running()).toBe(4);
      const arms = () => Array.from({length: geometry.instanceCount},(_,i) =>
        geometry.attributes.l.getW(i) === 8 && geometry.attributes.s.getW(i) === 1).filter(Boolean).length;
      expect(arms()).toBe(0);
      port.operate(new Map(),new Map([[0,2]])); // gas carrier
      expect(running()).toBe(0);
      expect(arms()).toBe(11);
      const clear = () => Array.from({length: gantries.instanceCount},(_,i) =>
        gantries.attributes.s.getW(i)).filter(x => x<0).length;
      expect(clear()).toBe(4);
      port.operate(new Map(),new Map([[0,4]])); // vehicle carrier
      expect(clear()).toBe(4);
      expect(arms()).toBe(0);
      port.closures([0]);
      port.operate(new Map([[0,1]]));
      expect(running()).toBe(0);
      port.closures([]);
      port.operate(new Map());
      expect(running()).toBe(0);
      expect(clear()).toBe(0);
      port.handle(0,.39);
      const above = new Vector3(), landed = new Vector3();
      expect(port.loadAnchor(0,above)).toBe(true);
      port.handle(0,1);
      expect(port.loadAnchor(0,landed)).toBe(true);
      expect(landed.length()).toBeLessThan(above.length());
      port.handle();
      expect(port.loadAnchor(0,above)).toBe(false);
      port.gauge(0,'yard',.84,.93);
      draw();
      const slots = geometry.attributes.s as InstancedBufferAttribute;
      const indices = Array.from({ length: geometry.instanceCount },(_,i) => slots.getW(i)).filter(x=>x>0);
      expect(indices).toEqual(Array.from({ length: 115 },(_,i) => i+1));
      const version = slots.version;
      port.gauge(0,'yard',.93,.84,true);
      draw();
      expect(port.u.uMeter.value.toArray()).toEqual([1,.93,.84,1]);
      expect(slots.version).toBe(version);
      port.gauge();
      draw();
      expect(geometry.instanceCount).toBe(original);
      expect(port.u.uMeter.value.x).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });
});
