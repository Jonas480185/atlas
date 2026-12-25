import { AdditiveBlending, BufferAttribute, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform } from 'three';
import { toXYZ, type World } from '../sim/data';
import type { SimEvent } from '../sim/events';

const inst = (n: number, k: number) => { const t = new InstancedBufferAttribute(new Float32Array(n * k), k); t.setUsage(DynamicDrawUsage); return t; };
/** Barriers across closed straits, light beams that mark every event from afar, and port towers. */
export class Markers {
  group = new Group(); private wg = new InstancedBufferGeometry(); private bg = new InstancedBufferGeometry(); private wp = inst(40, 3); private wd = inst(40, 3); private ws = inst(40, 3); private bp = inst(80, 3); private bs = inst(80, 3); private towers: InstancedBufferAttribute; private across: number[][] = []; /** where the main lane runs through each passage */ readonly gates: { lon: number; lat: number }[] = []; private grow = new Map<string, number>(); private cur: { key: string; p: number[]; d?: number[]; s: number; w: number }[] = [];
  constructor(readonly w: World, u: Record<string, IUniform>) {
    // the barrier stands across the main lane through each passage
    w.net.passages.forEach((p, i) => { const c = toXYZ(p.lon, p.lat, [0, 0, 0]) as number[]; let best = 9, dir = [1, 0, 0], at = c; const X = w.net.xyz; for (let e = 0; e < w.net.km.length; e++) if ((w.net.mask[e] >>> i) & 1) { const a = w.net.edges[2 * e] * 3, b = w.net.edges[2 * e + 1] * 3, ab = [0, 1, 2].map((k) => X[b + k] - X[a + k]), t = Math.max(0.02, Math.min(0.98, ab.reduce((s, x, k) => s + x * (c[k] - X[a + k]), 0) / (ab.reduce((s, x) => s + x * x, 0) || 1))), m = ab.map((x, k) => X[a + k] + x * t), dd = Math.hypot(m[0] - c[0], m[1] - c[1], m[2] - c[2]); if (dd < best) { best = dd; dir = ab; const l = Math.hypot(...m); at = m.map((x) => x / l); } }
      this.gates.push(best < 0.03 ? { lon: (Math.atan2(at[0], at[2]) * 180) / Math.PI, lat: (Math.asin(at[1]) * 180) / Math.PI } : { lon: p.lon, lat: p.lat });
      const q = [c[1] * dir[2] - c[2] * dir[1], c[2] * dir[0] - c[0] * dir[2], c[0] * dir[1] - c[1] * dir[0]], l = Math.hypot(...q) || 1; this.across.push(q.map((x) => x / l)); });
    const N = 24, wp: number[] = [], ix: number[] = []; for (let i = 0; i <= N; i++) { wp.push((i / N) * 2 - 1, 0, 0, (i / N) * 2 - 1, 1, 0); if (i < N) { const a = 2 * i; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    this.wg.setAttribute('position', new BufferAttribute(new Float32Array(wp), 3)); this.wg.setIndex(ix); this.wg.setAttribute('p', this.wp); this.wg.setAttribute('d', this.wd); this.wg.setAttribute('s', this.ws); this.wg.instanceCount = 0;
    const wall = new Mesh(this.wg, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, premultipliedAlpha: true, uniforms: u, vertexShader: /* glsl */ `attribute vec3 p,d,s; uniform float uAlt; varying vec2 vQ; varying vec3 vS; varying float vW; void main(){ vec3 f=cross(d,p); float W=clamp(uAlt*.15,.0035,.06)*s.y, H=W*.75*s.z; vQ=position.xy; vS=s; vW=W; vec3 g=normalize(p+d*position.x*W+f*(1.-position.x*position.x)*W*.22); gl_Position=projectionMatrix*viewMatrix*vec4(g*(1.0006+position.y*H),1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vS; uniform float uTime; float hex(vec2 p){ p=abs(p); return max(dot(p,vec2(.5,.866)),p.x); } void main(){ vec2 g=vec2(vQ.x*9.,vQ.y*5.6); vec2 r=vec2(1.,1.732),h=r*.5; vec2 a=mod(g,r)-h,b=mod(g-h,r)-h; vec2 c=dot(a,a)<dot(b,b)?a:b; float e=smoothstep(.40,.49,hex(c)); vec2 id=g-c; float fl=.55+.45*sin(uTime*2.2+id.x*3.1+id.y*5.3); float fade=(1.-pow(abs(vQ.x),6.))*(1.-pow(vQ.y,2.2)); float scan=exp(-81.*(vQ.y-fract(uTime*.33))*(vQ.y-fract(uTime*.33))); float base=exp(-vQ.y*26.);
        vec3 k=mix(vec3(1.,.42,.12),vec3(1.,.08,.40),smoothstep(.2,.9,vS.x)); float q=fade*(e*(.75+.5*fl)+.30+.14*fl+scan*.35+base*1.7)*mix(.55,1.,vS.x); gl_FragColor=vec4(k*q*1.25,min(.82,q*.9)); }` })); wall.frustumCulled = false; wall.renderOrder = 8;
    this.bg.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); this.bg.setIndex([0, 1, 2, 0, 2, 3]); this.bg.setAttribute('p', this.bp); this.bg.setAttribute('s', this.bs); this.bg.instanceCount = 0;
    const beam = new Mesh(this.bg, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: u, vertexShader: /* glsl */ `attribute vec3 p,s; uniform float uAlt; uniform vec3 uCam; varying vec2 vQ; varying float vS; void main(){ vQ=position.xy; vS=s.x*smoothstep(.10,.7,uAlt); vec3 r=normalize(cross(p,uCam-p)); float w=clamp(uAlt*.007,.0006,.010); gl_Position=projectionMatrix*viewMatrix*vec4(p*(1.+position.y*.30*min(uAlt,1.)*s.z)+r*position.x*w,1.); }`,
      fragmentShader: `varying vec2 vQ; varying float vS; uniform float uTime; void main(){ float c=exp(-vQ.x*vQ.x*9.)+.9*exp(-vQ.x*vQ.x*90.); gl_FragColor=vec4(vec3(1.,.10,.42)*c*pow(1.-vQ.y,1.6)*(.85+.25*sin(vQ.y*24.-uTime*5.))*vS*1.1,1.); }` })); beam.frustumCulled = false; beam.renderOrder = 9;
    // port towers: height follows ship calls
    const G = w.gateways, tg = new InstancedBufferGeometry(), cyl = new CylinderGeometry(1, 1, 1, 6, 1); tg.index = cyl.index; tg.setAttribute('position', cyl.attributes.position); tg.setAttribute('normal', cyl.attributes.normal); const p = inst(G.length, 3); this.towers = inst(G.length, 2); const max = Math.max(...G.map((g) => g.calls));
    G.forEach((g, i) => { toXYZ(g.lon, g.lat, p.array as Float32Array, 3 * i); (this.towers.array as Float32Array)[2 * i] = Math.sqrt(g.calls / max); }); tg.setAttribute('p', p); tg.setAttribute('s', this.towers); tg.instanceCount = G.length;
    const tower = new Mesh(tg, new ShaderMaterial({ uniforms: u, vertexShader: /* glsl */ `attribute vec3 p; attribute vec2 s; uniform float uAlt; varying float vY,vK,vD; uniform vec3 uSun; void main(){ vec3 E=normalize(vec3(p.z,0.,-p.x)),T=cross(p,E); float k=smoothstep(.10,.55,uAlt), w=clamp(uAlt*.0021,.0004,.0042), h=(.004+.052*s.x*s.x)*k*min(1.,uAlt*1.1); vY=position.y+.5; vK=s.y; vec3 n=E*normal.x+p*normal.y+T*normal.z; vD=max(dot(n,uSun),0.)*.6+.4; vec3 P=p*(1.0005+vY*h)+(E*position.x+T*position.z)*w; gl_Position=k<.01?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `varying float vY,vK,vD; void main(){ vec3 k=mix(vec3(.95,.72,.34),vec3(1.,.08,.40),vK); gl_FragColor=vec4(k*(vD*mix(.16,.75,vY)+smoothstep(.97,1.,vY)*1.5),1.); }` })); tower.frustumCulled = false; this.group.add(wall, beam, tower);
  }
  /** direction across the passage, for camera framing */
  gate(i: number) { return this.across[i]; }
  set(events: SimEvent[]) {
    const w = this.w, xyz = (lon: number, lat: number) => toXYZ(lon, lat, [0, 0, 0]) as number[]; this.cur = [];
    for (const e of events) {
      if (e.passage != null) { const p = w.net.passages[e.passage], g = this.gates[e.passage]; this.cur.push({ key: 'p' + e.id, p: xyz(g.lon, g.lat), d: this.across[e.passage], s: e.severity, w: /suez|panama|bosporus/.test(p.id) ? 0.7 : 1.1 }); }
      else if (e.gateway != null) { const g = w.gateways[e.gateway]; this.cur.push({ key: 'g' + e.id, p: xyz(g.lon, g.lat), s: e.severity, w: 1 }); }
      else if (e.area != null && w.areas[e.area]) { const a = w.areas[e.area]; this.cur.push({ key: 'a' + e.id, p: xyz(a.lon, a.lat), s: e.severity, w: 1 }); }
    }
    const t = this.towers.array as Float32Array; for (let i = 0; i < w.gateways.length; i++) t[2 * i + 1] = Math.max(0, ...events.filter((e) => e.gateway === i || (e.kind === 'blockade' && e.area === w.gateways[i].area)).map((e) => e.severity)); this.towers.needsUpdate = true;
  }
  update(dt: number) {
    let a = 0, b = 0; for (const x of this.cur) {
      const g = Math.min(1, (this.grow.get(x.key) ?? 0) + dt * 0.9); this.grow.set(x.key, g); const e = 1 - (1 - g) ** 3; if (x.d && a < 40) { (this.wp.array as Float32Array).set(x.p, 3 * a); (this.wd.array as Float32Array).set(x.d, 3 * a); (this.ws.array as Float32Array).set([x.s, x.w, e], 3 * a); a++; }
      if (b < 80) { (this.bp.array as Float32Array).set(x.p, 3 * b); (this.bs.array as Float32Array).set([0.35 + 0.65 * x.s, 1, e], 3 * b); b++; }
    }
    for (const k of this.grow.keys()) if (!this.cur.some((x) => x.key === k)) this.grow.delete(k);
    this.wg.instanceCount = a; this.bg.instanceCount = b; if (b) for (const t of [this.wp, this.wd, this.ws, this.bp, this.bs]) t.needsUpdate = true;
  }
}
