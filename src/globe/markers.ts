import {
  AdditiveBlending, BufferAttribute, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, type IUniform,
} from 'three';
import { toXYZ, type World } from '../sim/data';
import type { SimEvent } from '../sim/events';
import type { View } from './controller';
import { closureMeshes } from './closure';

const inst = (n: number, k: number) => new InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(DynamicDrawUsage);
const xyz = (lon: number, lat: number) => toXYZ(lon, lat, [0, 0, 0]) as number[];
const deg = 180 / Math.PI;

// The catalogue point can be on the bank. Project it onto the nearest
// affected lane and use that segment's tangent for the camera and barrier.
function crossing(net: World['net'], i: number) {
  const p = net.passages[i], center = new Vector3().fromArray(xyz(p.lon, p.lat));
  const at = center.clone(), along = new Vector3(1, 0, 0);
  const a = new Vector3(), b = new Vector3(), normal = new Vector3(), q = new Vector3();
  const tangent = new Vector3();
  let best = Infinity;
  for (let e = 0; e < net.mask.length; e++) {
    if (!(net.mask[e] & (1 << i))) continue;
    a.fromArray(net.xyz, net.edges[2 * e] * 3);
    b.fromArray(net.xyz, net.edges[2 * e + 1] * 3);
    normal.crossVectors(a, b).normalize();
    if (!normal.lengthSq()) continue;
    // Some arcs are thousands of km long. A chord projection on those
    // arcs can place the marker hundreds of km away from the shipping lane.
    q.copy(center).projectOnPlane(normal).normalize();
    if (tangent.crossVectors(a, q).dot(normal) < 0 || tangent.crossVectors(q, b).dot(normal) < 0) {
      q.copy(a.dot(center) > b.dot(center) ? a : b).normalize();
    }
    const distance = center.distanceToSquared(q);
    if (distance < best) {
      best = distance;
      along.crossVectors(normal, q);
      at.copy(q);
    }
  }
  const across = new Vector3().crossVectors(at, along).normalize();
  const east = new Vector3(at.z, 0, -at.x).normalize();
  const north = new Vector3().crossVectors(at, east);
  along.crossVectors(across, at);
  const bearing = Math.atan2(along.dot(east), along.dot(north)) * deg;
  // Choose the oblique side outside the default western sun glint.
  const course = (bearing + 270) % 180 - 90;
  const heading = course + (course < -15 ? 22 : -22);
  const lon = Math.atan2(at.x, at.z) * deg, lat = Math.asin(at.y) * deg;
  const dist = /^(suez|panama|bosporus)$/.test(p.id) ? 1.029
    : /^(good_hope|horn)$/.test(p.id) ? 1.082 : 1.047;
  return { lon, lat, heading, dist, tilt: 1.28, across: across.toArray() };
}

interface Marker {
  id: number;
  point: number[];
  severity: number;
  across?: number[];
}

/** Gates for passages, distant event beams and towers weighted by port calls. */
export class Markers {
  group = new Group();
  readonly gates: ReturnType<typeof crossing>[];
  private gates3D: InstancedBufferGeometry[];
  private bg = new InstancedBufferGeometry();
  private wp: InstancedBufferAttribute;
  private wd: InstancedBufferAttribute;
  private ws: InstancedBufferAttribute;
  private bp = inst(80, 3);
  private bs = inst(80, 3);
  private towers: InstancedBufferAttribute;
  private grow = new Map<number, number>();
  private cur: Marker[] = [];
  private dirty = false;

  constructor(readonly w: World, uniforms: Record<string, IUniform>, private calm = false) {
    const u = calm ? { ...uniforms, uTime: { value: 0 } } : uniforms;
    this.gates = w.net.passages.map((_, i) => crossing(w.net, i));
    this.wp = inst(this.gates.length, 3);
    this.wd = inst(this.gates.length, 3);
    this.ws = inst(this.gates.length, 2);
    this.gates3D = closureMeshes(u).map(mesh => {
      const g = mesh.geometry;
      g.setAttribute('p', this.wp);
      g.setAttribute('d', this.wd);
      g.setAttribute('s', this.ws);
      g.instanceCount = 0;
      this.group.add(mesh);
      return g;
    });

    this.bg.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.bg.setIndex([0, 1, 2, 0, 2, 3]);
    this.bg.setAttribute('p', this.bp);
    this.bg.setAttribute('s', this.bs);
    this.bg.instanceCount = 0;
    const beam = new Mesh(this.bg, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: AdditiveBlending, uniforms: u,
      vertexShader: /* glsl */ `
        attribute vec3 p,s;
        uniform float uAlt;
        uniform vec3 uCam;
        varying vec2 vQ;
        varying float vS;
        void main(){
          vQ=position.xy;
          vS=s.x*smoothstep(.10,.7,uAlt);
          vec3 r=cross(p,uCam);
          r/=max(.000001,length(r));
          float w=clamp(uAlt*.007,.0006,.010);
          vec3 P=p*(1.+position.y*.30*min(uAlt,1.)*s.z)+r*position.x*w;
          gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ;
        varying float vS;
        uniform float uTime;
        void main(){
          float c=exp(-vQ.x*vQ.x*9.)+.9*exp(-vQ.x*vQ.x*90.);
          float f=pow(max(0.,1.-vQ.y),1.6)*(.85+.25*sin(vQ.y*24.-uTime*5.));
          gl_FragColor=vec4(vec3(1.,.075,.055)*c*f*vS*1.1,1.);
        }`,
    }));
    beam.frustumCulled = false;
    beam.renderOrder = 9;
    this.group.add(beam);

    // port towers: height follows ship calls
    const G = w.gateways, tg = new InstancedBufferGeometry(), cyl = new CylinderGeometry(1, 1, 1, 6, 1); tg.index = cyl.index; tg.setAttribute('position', cyl.attributes.position); tg.setAttribute('normal', cyl.attributes.normal); const p = inst(G.length, 3); this.towers = inst(G.length, 2); const max = Math.max(...G.map((g) => g.calls));
    G.forEach((g, i) => { toXYZ(g.lon, g.lat, p.array as Float32Array, 3 * i); (this.towers.array as Float32Array)[2 * i] = Math.sqrt(g.calls / max); }); tg.setAttribute('p', p); tg.setAttribute('s', this.towers); tg.instanceCount = G.length;
    const tower = new Mesh(tg, new ShaderMaterial({ uniforms: u, vertexShader: /* glsl */ `attribute vec3 p; attribute vec2 s; uniform float uAlt; varying float vY,vK,vD; uniform vec3 uSun; void main(){ vec3 E=normalize(vec3(p.z,0.,-p.x)),T=cross(p,E); float k=smoothstep(.10,.55,uAlt), w=clamp(uAlt*.0021,.0004,.0042), h=(.004+.052*s.x*s.x)*k*min(1.,uAlt*1.1); vY=position.y+.5; vK=s.y; vec3 n=E*normal.x+p*normal.y+T*normal.z; vD=max(dot(n,uSun),0.)*.6+.4; vec3 P=p*(1.0005+vY*h)+(E*position.x+T*position.z)*w; gl_Position=k<.01?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `varying float vY,vK,vD; void main(){ vec3 k=mix(vec3(.95,.72,.34),vec3(1.,.08,.40),vK); gl_FragColor=vec4(k*(vD*mix(.16,.75,vY)+smoothstep(.97,1.,vY)*1.5),1.); }` })); tower.frustumCulled = false; this.group.add(tower);
  }

  gate(i: number) { return this.gates[i].across; }

  closeup(i: number): View {
    const { lon, lat, dist, heading, tilt } = this.gates[i];
    return { lon, lat, dist, heading, tilt };
  }

  set(events: SimEvent[]) {
    const passages = new Map<number, SimEvent>();
    const ports = new Map<number, number>(), blockades = new Map<number, number>();
    this.cur = [];
    for (const e of events) {
      if (e.passage != null) {
        const previous = passages.get(e.passage);
        if (!previous || previous.severity < e.severity) passages.set(e.passage, e);
        continue;
      }
      if (e.gateway != null) ports.set(e.gateway, Math.max(ports.get(e.gateway) ?? 0, e.severity));
      if (e.kind === 'blockade' && e.area != null) {
        blockades.set(e.area, Math.max(blockades.get(e.area) ?? 0, e.severity));
      }
      const place = e.gateway != null ? this.w.gateways[e.gateway] : e.area != null ? this.w.areas[e.area] : null;
      if (place) this.cur.push({ id: e.id, point: xyz(place.lon, place.lat), severity: e.severity });
    }
    for (const [i, e] of passages) {
      const g = this.gates[i];
      if (e.severity > .02) this.cur.push({ id: e.id, point: xyz(g.lon, g.lat), severity: e.severity, across: g.across });
    }
    for (const k of this.grow.keys()) if (!this.cur.some(x => x.id === k)) this.grow.delete(k);
    this.dirty = true;
    const t = this.towers.array;
    this.w.gateways.forEach((g, i) => {
      t[2 * i + 1] = Math.max(ports.get(i) ?? 0, blockades.get(g.area) ?? 0);
    });
    this.towers.needsUpdate = true;
  }

  update(dt: number) {
    if (!this.dirty) return;
    this.dirty = false;
    let a = 0, b = 0;
    for (const x of this.cur) {
      const growth = this.calm ? 1 : Math.min(1, (this.grow.get(x.id) ?? 0) + dt * 1.15);
      this.grow.set(x.id, growth);
      if (growth < 1) this.dirty = true;
      const ease = 1 - (1 - growth) ** 3;
      if (x.across) {
        this.wp.array.set(x.point, 3 * a);
        this.wd.array.set(x.across, 3 * a);
        this.ws.setXY(a++, x.severity, ease);
      }
      if (b < this.bp.count) {
        this.bp.array.set(x.point, 3 * b);
        this.bs.setXYZ(b++, .35 + .65 * x.severity, 1, ease);
      }
    }
    for (const g of this.gates3D) g.instanceCount = a;
    this.bg.instanceCount = b;
    if (a) this.wp.needsUpdate = this.wd.needsUpdate = this.ws.needsUpdate = true;
    if (b) this.bp.needsUpdate = this.bs.needsUpdate = true;
  }
}
