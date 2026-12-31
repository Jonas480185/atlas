import { BufferAttribute, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NotEqualStencilFunc, ReplaceStencilOp, ShaderMaterial, Vector3, type BufferGeometry, type IUniform } from 'three';
import { toXYZ, type World } from '../sim/data';
import type { SimEvent } from '../sim/events';
import { BASIN, COMMON } from './glsl';
import { Kit } from './hulls';
import { Shorelines } from './shorelines';
import { apron, crane } from './quayside';

/** What the fragment shader draws on a block. */
const QUAY = 0, BOXES = 1, TOWER = 2, SHED = 3, TANK = 4, LIGHT = 5, ROCK = 6, CRANE = 7, APRON = 8;
/** x along the quay, z inland, base height, width, height, depth, kind, seed; all lengths in ship lengths */
type Part = [number, number, number, number, number, number, number, number];
interface Site { c: Vector3; e: Vector3; port: number; sea: number; pop: number; berths: number; parts: [Part[], Part[], Part[], Part[]] | null }
const CAP = [16000, 700, 500, 4, 24];

const place = /* glsl */ `${BASIN}
attribute vec3 c,e; attribute vec4 l,s,col; attribute float seed; uniform float uLen,uRise; varying vec3 vN,vO,vS; varying vec4 vC; varying float vK,vR,vF,vY,vClosed;
// Use the same articulated pose for the lit model and its projected shadow.
// A closed berth hoists the trolley clear of the water and folds the boom.
uniform float uCraneMotion,uWork,uPark;
vec3 part() {
  vec3 p=position;
  if(l.w<6.5) return p*s.xyz;
  float delay=fract(l.x*1.41)*.20;
  float fold=l.w>8.5 ? smoothstep(delay,delay+.8,uPark) : step(.97,s.w);
  float closed=max(step(.97,s.w),step(.01,fold));
  float clock=l.w>7.5 ? uWork : uTime*uCraneMotion*(1.-s.w);
  if(l.w>7.5 && col.a>5.5) {
    float run=sin(clock*.37+l.x*4.);
    p.x+=.48*run;
    p.z+=.062;
  } else if(col.a>3.5) {
    float t=fract(clock*.075+l.x*2.7);
    float across=smoothstep(.12,.42,t)-smoothstep(.6,.9,t);
    p.z+=mix(.12,-.04,across*(1.-closed));
    float lift=smoothstep(.01,.12,t)-smoothstep(.90,1.,t);
    float down=smoothstep(.42,.49,t)-smoothstep(.52,.60,t);
    if(p.y<.15) p.y+=mix(.077*lift-.01*down,.077,closed);
    if(col.a>4.5 && closed>.5) p=vec3(0.);
  } else if(closed>.5 && p.z<-.034 && p.y>.19 && p.y<.24) {
    vec2 h=p.yz-vec2(.206,-.034);
    float c=cos(1.06*fold),sn=sin(1.06*fold);
    p.yz=vec2(.206,-.034)+mat2(c,sn,-sn,c)*h;
  }
  return p*s.xyz;
}
float site(out vec3 b,out vec3 a,out vec3 inl){ inl=cross(c,e); b=normalize(c+(e*l.x+inl*l.y)*uLen); a=e; vec2 uv=uvOf(b); float g=bed(b,heightAt(uv)); bool land=l.w>1.5&&l.w<2.5; if(land&&localCoast(b,coastAt(uv))<.004) return -1.; return 1.+(land?max(g,.00027):(l.w<.5||l.w>5.5&&l.w<6.5?.00026:max(g,.00026+uLen*.022))); }`;

/** Ports with cranes, yards and tanks, and the skylines of large cities. Built only near the camera. */
export class Harbours {
  group = new Group(); readonly u: Record<string, IUniform>; private sites: Site[] = []; private g: InstancedBufferGeometry[] = []; private at: Record<string, InstancedBufferAttribute>[] = []; private shown = ''; private clock = 0;
  private shores: Shorelines;
  private base = '';
  private restricted = new Map<number, number>();
  private foreground = -1;

  /** Project only the interventions that suspend activity at the terminal. */
  set(events: SimEvent[]) {
    if (!this.restricted.size && !events.length) return;
    const next = new Map<number, number>();
    for (const event of events) {
      if (event.kind === 'port' && event.gateway != null) {
        next.set(event.gateway, Math.max(event.severity, next.get(event.gateway) ?? 0));
      } else if (event.kind === 'blockade') {
        this.w.gateways.forEach((g, i) => {
          if (g.area === event.area) next.set(i, Math.max(event.severity, next.get(i) ?? 0));
        });
      }
    }
    if (next.size === this.restricted.size && [...next].every(([i, value]) => value === this.restricted.get(i))) return;
    this.restricted = next;
    this.shown = '-';
    this.clock = 0;
  }

  constructor(readonly w: World, shared: Record<string, IUniform>, readonly detail: number, calm: boolean) {
    this.shores = new Shorelines(w.gateways.length);
    shared.uShore.value = this.shores.texture;
    this.u = { ...shared, uCraneMotion: { value: calm ? 0 : 1 }, uWork: { value: 0 }, uPark: { value: 0 }, uLen: { value: 0.0012 }, uRise: { value: 0 } };
    const mat = new ShaderMaterial({ side: DoubleSide, uniforms: this.u, vertexShader: /* glsl */ `${COMMON} ${place}
      void main(){ vec3 b,a,i; float R=site(b,a,i); vec3 q=part(); q.y*=uRise; vec3 P=b*(R+(l.z*uRise+q.y)*uLen)+(a*q.x+i*q.z)*uLen; vN=normalize(a*normal.x+b*normal.y+i*normal.z); vO=vec3(q.x+s.x*.5,q.y,q.z+s.z*.5); vS=normal; vC=col; vK=l.w; vR=seed; vClosed=step(.97,s.w); vF=dot(b,uSun); vY=position.y; gl_Position=R<0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: /* glsl */ `varying vec3 vN,vO,vS; varying vec4 vC; varying float vK,vR,vF,vY,vClosed; ${COMMON}
      uniform float uCraneMotion;
      vec3 paint(float h){ return h<.2?vec3(.55,.08,.05):h<.38?vec3(.04,.18,.38):h<.54?vec3(.70,.30,.05):h<.70?vec3(.58,.60,.58):h<.85?vec3(.04,.30,.24):vec3(.62,.46,.10); }
      void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float day=smoothstep(-.10,.18,vF), night=1.-smoothstep(-.06,.12,vF); vec3 c=vec3(.5),glow=vec3(0.); float top=step(.5,vS.y), side=abs(vS.x)>.5?vO.z:vO.x;
        if(vK<.5){ vec2 p=vO.xz; c=vec3(.40,.40,.385)*(.88+.16*noise(vec3(p*34.,vR))); float w=fwidth(p.x)+.0015; c=mix(c,vec3(.75,.58,.10),top*(1.-smoothstep(.0,w,abs(p.y-.022)-.002))); c=mix(c,vec3(.25,.26,.265),top*smoothstep(.5,.0,abs(fract(p.y/.115+.18)-.5)-.36)*step(.13,p.y)); vec2 m=fract(p/vec2(.27,.23))-.5; glow=vec3(1.,.62,.26)*exp(-dot(m,m)*14.)*.30*top; if(top<.5) c*=.7; }
        else if(vK<1.5){ vec3 z=vec3(.052,.0165,.021); vec3 id=floor(vO/z), f=fract(vO/z); if(top>.5) id.y=9.; else if(abs(vS.x)>.5) id.x=0.; c=paint(hash(id+vR*91.)); float seam=min(min(top>.5||abs(vS.z)>.5?min(f.x,1.-f.x)*2.4:1.,top>.5||abs(vS.x)>.5?min(f.z,1.-f.z):1.),top>.5?1.:min(f.y,1.-f.y)); c*=mix(.42,1.,smoothstep(.0,.14,seam))*(top>.5?.95:.86+.14*sin(side*1500.)*(1.-smoothstep(.0004,.0016,fwidth(side)))); }
        else if(vK<2.5){ float k=fract(vR*7.3); vec3 wall=k<.24?vec3(.12,.18,.23):k<.60?vec3(.66,.62,.55):k<.84?vec3(.48,.50,.51):vec3(.52,.36,.27); vec2 g=vec2(side/.0072,vO.y/.0092), id=floor(g), f=fract(g); float px=max(fwidth(g.x),fwidth(g.y)), fine=1.-smoothstep(.35,.95,px); float win=smoothstep(.12,.2,f.x)*smoothstep(.88,.8,f.x)*smoothstep(.2,.3,f.y)*smoothstep(.86,.78,f.y); c=mix(wall,k<.24?vec3(.16,.27,.36):vec3(.07,.11,.15),mix(.30,win,fine)); float on=step(.52,hash(vec3(id,vR*57.+floor(abs(vS.x)*3.)))); glow=mix(vec3(1.,.70,.36),vec3(.80,.90,1.),step(.8,hash(vec3(id.yx,vR))))*mix(.07+.32*pow(hash(vec3(vR*31.,1.,4.)),2.),win*on,fine)*1.5; if(top>.5){ c=wall*.72+.05; glow=vec3(0.); } c*=.62+.38*smoothstep(0.,.05,vO.y); }
        else if(vK<3.5){ c=mix(vec3(.62,.64,.64),vec3(.20,.33,.42),step(.6,vR)); c*=.88+.12*sin(vO.x*420.)*(1.-smoothstep(.001,.005,fwidth(vO.x))); if(top<.5){ float d=fract(vO.x/.05); c=mix(c,vec3(.14),smoothstep(.2,.24,d)*smoothstep(.8,.76,d)*step(vO.y,.026)); } }
        else if(vK<4.5){ c=vec3(.76,.77,.75)*(.93+.07*step(.5,vY)); c=mix(c,vec3(.52,.22,.12),step(.93,vY)*(1.-top)); }
        else if(vK<5.5){ c=mix(vec3(.85),vec3(.72,.08,.06),step(.5,fract(vY*2.5+.1))); glow=vec3(1.,.86,.55)*step(.86,vY)*9.*pow(.5+.5*sin(uTime*uCraneMotion*1.7+vR*9.),12.); }
        else if(vK<6.5) c=vec3(.24,.23,.21)*(.7+.6*noise(vO*90.));
        float under=0.; if(vK<.5) under=1.-smoothstep(.108,.118,vO.y); else if(vK>5.5&&vK<6.5) under=1.-smoothstep(.080,.090,vO.y);
        if(vK<6.5) { c=mix(c,vec3(.03,.13,.17),under*.9); glow*=1.-under; }
        if(vK>6.5) {
          c=vC.rgb;
          if(vC.a>.5 && vC.a<1.5) {
            vec3 paint_=vR<.33?vec3(.72,.12,.038):vR<.66?vec3(.04,.31,.4):vec3(.57,.65,.71);
            c=mix(paint_,vec3(.85,.115,.025),vClosed*.70);
          } else if(vC.a>2.5 && vC.a<3.5) {
            c=vec3(2.,.06,.01)*(1.+2.*vClosed);
            glow=c*2.;
          } else if(vC.a>1.5 && vC.a<2.5 || vC.a>6.5) {
            glow=mix(vec3(1.,.82,.54),vec3(1.,.10,.018),vClosed)*5.;
          }
          if(vC.a>4.5 && vC.a<5.5) c*=.81+.19*cos(side*920.);
        }
        vec3 warm=mix(vec3(1.,.55,.30),vec3(1.,.96,.90),smoothstep(0.,.4,vF)); float d=max(dot(n,uSun),0.); vec3 o=c*(warm*d*1.55*day+vec3(.52,.60,.72)*.72*day*(.6+.4*n.y)+vec3(.05,.07,.11)*(vK>1.5&&vK<2.5?.45:1.)); vec3 V=normalize(uCam); if(vK>1.5&&vK<2.5&&fract(vR*7.3)<.24) o+=vec3(.30,.45,.62)*day*.22*(1.-top); o+=(glow+c*vec3(1.,.66,.34)*(vK<1.5||vK>2.5?.10:.03))*night; gl_FragColor=vec4(o,1.); }` });
    // shadows are the same shapes flattened along the sunlight; the stencil keeps overlaps from doubling up
    const shade = new ShaderMaterial({ side: DoubleSide, transparent: true, forceSinglePass: true, depthWrite: false, stencilWrite: true, stencilFunc: NotEqualStencilFunc, stencilRef: 1, stencilZPass: ReplaceStencilOp, uniforms: this.u, vertexShader: /* glsl */ `${COMMON} ${place} varying float vA;
      void main(){ vec3 b,a,i; float R=site(b,a,i); vec3 v=part(); float y=(l.z+v.y)*uRise; vec3 q=a*v.x+i*v.z; float up=max(dot(b,uSun),.22); vec3 flat_=uSun-b*dot(uSun,b); vec3 P=b*(R+uLen*.0016)+(q-flat_/up*y)*uLen; vA=smoothstep(.0,.2,dot(b,uSun))*uRise; gl_Position=R<0.||l.w<.5||l.w>5.5&&l.w<6.5?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`, fragmentShader: `varying float vA; void main(){ gl_FragColor=vec4(.005,.012,.025,.50*vA); }` });
    const k = new Kit(); k.box(-0.5, 0.5, 0, 1, -0.5, 0.5, [0, 0, 0]); const cyl = new CylinderGeometry(0.5, 0.5, 1, 14, 1).toNonIndexed().translate(0, 0.5, 0);
    this.make([k.p, k.n, k.c], CAP[0], mat, shade); this.make([[...cyl.attributes.position.array], [...cyl.attributes.normal.array], new Array(cyl.attributes.position.count * 4).fill(0)], CAP[1], mat, shade);
    for (const kit of [crane(false), apron(), crane(true)]) this.make([kit.p, kit.n, kit.c], CAP[this.g.length], mat, shade);
  }
  private make([p, n, c]: number[][], cap: number, mat: ShaderMaterial, shade: ShaderMaterial) {
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setAttribute('col', new BufferAttribute(new Float32Array(c), 4));
    const mk = (name: string, size: number) => { const t = new InstancedBufferAttribute(new Float32Array(cap * size), size); t.setUsage(DynamicDrawUsage); g.setAttribute(name, t); return t; };
    this.at.push({ c: mk('c', 3), e: mk('e', 3), l: mk('l', 4), s: mk('s', 4), seed: mk('seed', 1) }); g.instanceCount = 0; this.g.push(g);
    const m = new Mesh(g as BufferGeometry, mat), d = new Mesh(g as BufferGeometry, shade); m.frustumCulled = d.frustumCulled = false; d.renderOrder = 3; this.group.add(m, d);
  }
  async load(base: string) {
    this.base = base;
    const r = await fetch(`${base}data/places.json`); if (!r.ok) throw new Error('Could not load places.json'); const { ports, cities } = (await r.json()) as { ports: [number, number, number][]; cities: [number, number, number][] };
    const frame = (lon: number, lat: number, sea: number) => { const c = new Vector3(...(toXYZ(lon, lat, [0, 0, 0]) as [number, number, number])), east = new Vector3(c.z, 0, -c.x).normalize(), north = new Vector3().crossVectors(c, east), a = (sea * Math.PI) / 180, inland = east.multiplyScalar(-Math.sin(a)).addScaledVector(north, -Math.cos(a)); return { c, e: new Vector3().crossVectors(inland, c).normalize() }; };
    ports.forEach(([lon, lat, sea], i) => { const n = this.w.gateways[i].calls; this.sites.push({ ...frame(lon, lat, sea), port: i, sea, pop: 0, berths: n > 60000 ? 4 : n > 15000 ? 3 : 2, parts: null }); });
    cities.forEach(([lon, lat, pop], i) => this.sites.push({ ...frame(lon, lat, (i * 47) % 90), port: -1, sea: 0, pop, berths: 0, parts: null }));
  }
  private inland = new Vector3();
  /** position and heading of a ship alongside, or false if the port has no such berth */
  berth(port: number, slot: number, len: number, p: Vector3, d: Vector3) { const s = this.sites[port]; if (!s || slot >= s.berths) return false; d.copy(s.e); p.copy(s.c).addScaledVector(s.e, (slot - (s.berths - 1) / 2) * 1.12 * len).addScaledVector(this.inland.crossVectors(s.c, s.e), -0.109 * len).normalize(); return true; }
  /** a camera position that looks across the water at the quay */
  view(port: number) { const s = this.sites[port]; return s && { lon: (Math.atan2(s.c.x, s.c.z) * 180) / Math.PI, lat: (Math.asin(s.c.y) * 180) / Math.PI, dist: 1.0105, tilt: 1.12, heading: ((s.sea + 145 + 540) % 360) - 180 }; }
  private build(s: Site): NonNullable<Site['parts']> {
    const box: Part[] = [], tank: Part[] = [], cranes: Part[] = [], berths: Part[] = []; let q = 77 + (s.port >= 0 ? s.port * 131 : Math.round(s.c.x * 9999) + 12000); const r = () => ((q = (q * 16807) % 2147483647) / 2147483647); r(); r();
    if (s.port >= 0) {
      const W = s.berths * 1.12 + 0.3, x0 = -W / 2, D = 0.92, g = this.w.gateways[s.port], wet = g.w[1] ?? 1, put = (x: number, z: number, w: number, h: number, d: number, k: number, y = 0) => box.push([x, z, y, w, h, d, k, r()]);
      put(0, D / 2 - 0.02, W, 0.14, D, QUAY, -0.118); const oil = wet > 0.2 ? 0.26 : 0.12, xo = x0 + W * oil;
      for (let x = xo + 0.16; x < x0 + W - 0.1; x += 0.2 + r() * 0.13) cranes.push([x, 0.055, 0, 1, 1.24, 1, CRANE, ((s.port * 7) % 3) / 3 + 0.05]);
      for (let x = xo + 0.2; x < x0 + W - 0.12; x += 0.30) for (let z = 0.2; z < 0.62; z += 0.115) if (r() < 0.9) for (let i = 0; i < 2; i++) put(x - 0.066 + i * 0.132, z, 0.104, 0.0165 * (1 + Math.floor(r() * 4.4)), 0.084, BOXES);
      for (let x = xo + 0.2; x < x0 + W - 0.15; x += 0.34) put(x, 0.76, 0.27, 0.036 + r() * 0.02, 0.13, SHED);
      for (let x = x0 + 0.09; x < xo - 0.02; x += 0.125) for (let z = 0.2; z < 0.8; z += 0.13) { const d = 0.07 + r() * 0.035; tank.push([x, z, 0, d, 0.03 + r() * 0.03, d, TANK, r()]); }
      for (let i = 0; i < s.berths; i++) {
        berths.push([(i - (s.berths - 1)/2)*1.12, 0, 0, 1, 1, 1, APRON, r()]);
      }
      const bx = x0 - 0.12, len = 0.75; put(bx, -len / 2 + 0.1, 0.045, 0.11, len, ROCK, -0.09); put(bx + W * 0.16, -len + 0.1, W * 0.32, 0.11, 0.045, ROCK, -0.09); tank.push([bx + W * 0.32, -len + 0.1, 0, 0.026, 0.12, 0.026, LIGHT, r()]);
    } else {
      const n = Math.round(Math.min(820, 130 + s.pop * 62) * this.detail), R = 0.34 + 0.30 * Math.sqrt(s.pop), cell = 0.066, used = new Set<string>(), near = this.sites.filter((p) => p.port >= 0 && p.c.distanceToSquared(s.c) < 1e-4), v = new Vector3(), up = new Vector3().crossVectors(s.c, s.e), top = Math.min(1, 0.32 + Math.sqrt(s.pop / 12));
      for (let i = 0; i < n * 3 && box.length < n; i++) {
        const a = r() * 6.2832, d = R * Math.pow(r(), 0.72), ix = Math.round((d * Math.cos(a)) / cell), iz = Math.round((d * Math.sin(a)) / cell), key = ix + ',' + iz; if (used.has(key) || ix % 5 === 0 || iz % 6 === 0) continue; used.add(key); const x = ix * cell, z = iz * cell;
        v.copy(s.c).addScaledVector(s.e, x * 0.0012).addScaledVector(up, z * 0.0012).normalize(); if (near.some((p) => { const o = v.clone().sub(p.c), X = o.dot(p.e) / 0.0012, Z = o.dot(new Vector3().crossVectors(p.c, p.e)) / 0.0012; return Math.abs(X) < p.berths * 0.56 + 0.25 && Z > -0.4 && Z < 1; })) continue;
        const f = Math.exp((-d * d) / (R * R * 0.16)), h = 0.016 + 0.022 * r() + top * f * 0.27 * Math.pow(r(), 1.7), slim = h > 0.11 ? 0.8 : 1, w = (0.044 + r() * 0.020) * slim, dd = (0.044 + r() * 0.020) * slim, seed = r(); box.push([x, z, -0.02, w, h + 0.02, dd, TOWER, seed]); if (h > 0.10) { box.push([x, z, h, w * 0.62, h * 0.22, dd * 0.62, TOWER, seed]); if (r() < 0.5) box.push([x, z, h * 1.22, 0.0035, 0.045, 0.0035, SHED, 0.1]); }
      }
    }
    return [box, tank, cranes, berths];
  }
  private target = new Vector3();
  private xyz = [0, 0, 0];
  private basin(alt: number, len: number, lon: number, lat: number) {
    const { uPort, uQuay, uDeck } = this.u;
    this.foreground = -1;
    uPort.value.w = 0;
    if (alt > .025 || uDeck.value.lengthSq() > .5) return;
    this.target.fromArray(toXYZ(lon, lat, this.xyz));
    // A neighbouring harbour's shoreline tile can otherwise erase the
    // narrower channel on the Panama or Suez close-up.
    let closest: Site | undefined, min = .002 ** 2;
    for (let i = 0; i < this.w.gateways.length; i++) {
      const site = this.sites[i], d = this.target.distanceToSquared(site.c);
      if (d < min) { closest = site; min = d; }
    }
    if (!closest) return;
    const { c, e, berths } = closest;
    if (alt < .009) this.foreground = closest.port;
    this.u.uShoreK.value = this.shores.show(closest.port, this.base) ? Math.min(1, (.025 - alt) / .012) : 0;
    uPort.value.set(c.x, c.y, c.z, len);
    uQuay.value.set(e.x, e.y, e.z, .56 * berths + .15);
  }
  update(dt: number, cam: Vector3, alt: number, len: number, view: { lon: number; lat: number }) {
    const previous = this.foreground;
    this.basin(alt, Math.min(.0026, len), view.lon, view.lat);
    if (previous !== this.foreground) {
      this.clock = 0;
      this.u.uPark.value = 0;
    }
    const severity = this.restricted.get(this.foreground) ?? 0;
    const { uPark, uWork, uCraneMotion } = this.u;
    const shut = severity >= .97, step = uCraneMotion.value ? dt*.84 : 1;
    uPark.value = shut ? Math.min(1, uPark.value+step) : Math.max(0, uPark.value-step);
    if (!uPark.value && this.foreground >= 0) uWork.value += dt*(1-severity)*uCraneMotion.value;
    this.u.uLen.value = Math.min(.0026, len);
    const want = Math.max(0, Math.min(1, (.40-alt)/.14));
    this.u.uRise.value += (want - this.u.uRise.value) * Math.min(1, dt*4);
    this.group.visible = this.u.uRise.value > .01;
    if (!this.group.visible || (this.clock -= dt) > 0) return;
    this.clock = .35;
    const reach = Math.min(.42, .035 + alt * 2.4), n = cam.clone().normalize();
    const near = this.sites.map((s, i) => [s.c.distanceTo(n), i] as const)
      .filter(x => x[0] < reach).sort((a,b) => a[0]-b[0]).slice(0,70);
    const key = this.foreground+'|'+near.map(x => x[1]).sort((a,b) => a-b).join();
    if (key === this.shown) return;
    this.shown = key;
    const counts = CAP.map(() => 0);
    for (const [,i] of near) {
      const site = this.sites[i], close = site.port >= 0 && site.port === this.foreground;
      const restriction = this.restricted.get(site.port) ?? 0;
      (site.parts ??= this.build(site)).forEach((list, m) => {
        if (m === 3 && !close) return;
        const batch = close && m === 2 ? 4 : m, A = this.at[batch];
        for (const p of list) {
          const k = counts[batch];
          if (k >= CAP[batch]) break;
          counts[batch]++;
          A.c.setXYZ(k, site.c.x, site.c.y, site.c.z);
          A.e.setXYZ(k, site.e.x, site.e.y, site.e.z);
          A.l.setXYZW(k, p[0], p[1], p[2], batch === 4 ? 9 : p[6]);
          A.s.setXYZW(k, p[3], p[4], p[5], restriction);
          A.seed.setX(k, p[7]);
        }
      });
    }
    counts.forEach((count, m) => {
      this.g[m].instanceCount = count;
      this.group.children[2*m].visible = this.group.children[2*m+1].visible = count > 0;
      if (count) for (const t of Object.values(this.at[m])) t.needsUpdate = true;
    });
  }
}
