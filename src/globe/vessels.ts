import { Box3, BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Line3, Mesh, Ray, ShaderMaterial, Vector2, Vector3, type IUniform } from 'three';
import type { World } from '../sim/data';
import { toXYZ } from '../sim/data';
import type { Voyage } from '../sim/ships';
import { Hulls } from './hulls';

export interface Track { v: Voyage; xyz: Float32Array; cum: Float32Array; i: number; at: number }
const KM = 6371;
export function makeTrack(w: World, v: Voyage, at = 0): Track {
  const X = w.net.xyz, n = v.nodes.length + 1, xyz = new Float32Array(3 * n), cum = new Float32Array(n);
  toXYZ(v.lon, v.lat, xyz, 0);
  for (let i = 1; i < n; i++) {
    const k = v.nodes[i - 1] * 3;
    for (let j = 0; j < 3; j++) xyz[i * 3 + j] = X[k + j];
    const d = xyz[i*3] * xyz[i*3-3] + xyz[i*3+1] * xyz[i*3-2] + xyz[i*3+2] * xyz[i*3-1];
    cum[i] = cum[i-1] + Math.acos(Math.min(1, d)) * KM;
  }
  return { v, xyz, cum, i: 1, at };
}
/** Draws the fleet. Each ship's position is a function of the clock, so nothing is streamed per frame. */
export class Vessels {
  mesh: Mesh; mat: ShaderMaterial; tracks: Track[] = []; pos: Float32Array; dir: Float32Array; private inf: Float32Array; private P: InstancedBufferAttribute; private D: InstancedBufferAttribute; private I: InstancedBufferAttribute; private g: InstancedBufferGeometry; filter = -1; hulls: Hulls; sel = -1; model = 0; len = 0.001; private past: Track[][] = []; berth: ((port: number, slot: number, len: number, p: Vector3, d: Vector3) => boolean) | null = null; private slots = new Map<number, number>(); private bp = new Vector3(); private bd = new Vector3();
  aboard = false;
  private sight = new Line3();
  private center = new Vector3();
  private closest = new Vector3();
  /** Other hulls are deliberately oversized for visibility on the globe. When
   * riding, fade just the ones that would overlap the camera or its subject. */
  private opacity(x: number, y: number, z: number) {
    const p = this.center.set(x, y, z);
    if (p.distanceToSquared(this.sight.start) > .01) return 1;
    p.setLength(1.00026);
    this.sight.closestPointToPoint(p, true, this.closest);
    const d = p.distanceTo(this.closest) / this.len;
    const t = Math.max(0, Math.min(1, (d - 1.05) / .55));
    return t * t * (3 - 2 * t);
  }
  constructor(readonly w: World, res: Vector2, readonly cam: Vector3, n: number, shared: Record<string, IUniform>) {
    this.pos = new Float32Array(n * 3); this.dir = new Float32Array(n * 3); this.inf = new Float32Array(n * 4); this.g = new InstancedBufferGeometry();
    this.g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (a: Float32Array, k: number) => { const t = new InstancedBufferAttribute(a, k); t.setUsage(DynamicDrawUsage); return t; }; this.P = mk(this.pos, 3); this.D = mk(this.dir, 3); this.I = mk(this.inf, 4); this.g.setAttribute('p', this.P); this.g.setAttribute('d', this.D); this.g.setAttribute('q', this.I);
    this.mat = new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: false, uniforms: { uRes: { value: res }, uCam: { value: cam }, uAlt: { value: 1 }, uT: { value: 0 }, uPx: { value: 1 }, uSel: { value: -1 }, uFocus: { value: 0 }, uSun: shared.uSun ?? { value: new Vector3(1, 0, 0) }, uModel: { value: 0 }, uLen: { value: 0.001 } },
      vertexShader: /* glsl */ `attribute vec3 p,d; attribute vec4 q; uniform vec3 uCam,uSun; uniform float uAlt,uPx,uSel,uLen,uModel,uFocus; varying vec2 vQ,vEye; varying vec4 vI; varying float vA,vSel,vLight;
      void main(){ vQ=position.xy; if(vQ.x<0.) vQ.x*=1.+2.2*uModel; vQ.y*=1.+.9*uModel; vI=q; vec3 n=normalize(p), r=normalize(cross(d,n)); float dist=length(uCam-p);
        float size=dist*uPx*mix(4.6,3.3,smoothstep(.25,2.,uAlt)); size=max(size,.0011); vSel=float(abs(uSel-float(gl_InstanceID))<.5); size*=1.+vSel*.9+step(.5,q.y)*step(q.y,1.5)*.25;
        float modelLength=q.y>2.5?min(.0026,uLen)*.96:uLen*(.80+.35*fract(float(gl_InstanceID)*.61803));
        size=mix(size,modelLength*.36,uModel);
        vLight=smoothstep(-.18,.24,dot(n,uSun));
        vec3 eye=normalize(uCam-p);
        vEye=vec2(dot(eye,d),dot(eye,r));
        vA=q.w*mix(1.,.46,uFocus*(1.-vSel))*smoothstep(.02,.22,dot(n,normalize(uCam-p)));
        vec3 P=mix(p*1.0014,n*1.000258,uModel)+(d*vQ.x*2.6+r*vQ.y*1.15)*size; gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.); if(vA<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vQ,vEye; varying vec4 vI; varying float vA,vSel,vLight; uniform float uModel,uT; float hs(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
      vec3 cls(float c){ return c<.5||c>3.5?vec3(.98,.67,.24):(c<2.5?vec3(.30,.86,.78):vec3(.71,.67,1.)); }
      void main(){ float x=vQ.x*2.6, y=vQ.y*1.15; // hull from -0.75 to 1.05, tapering bow
        float w=.40*(1.-smoothstep(.25,1.05,x)); float hull=(1.-smoothstep(-.10,.10,abs(y)-w))*smoothstep(-.88,-.72,x)*(1.-smoothstep(1.0,1.1,x));
        float wake=smoothstep(-2.6,-.7,x)*(1.-smoothstep(-.8,-.6,x)); wake*=1.-smoothstep(.0,.34+(-.7-x)*.10,abs(y)); wake*=.34*(1.-step(.5,vI.y)*step(vI.y,1.5));
        vec3 c=cls(vI.x); float wait=step(.5,vI.y)*step(vI.y,1.5), re=step(1.5,vI.y); c=mix(c,vec3(1.,.25,.62),wait); 
        float glow=exp(-(x*x*.9+y*y*4.5)*1.6)*.32; if(re>.5){ wake*=1.9; }
        vec3 wc=mix(c,vec3(1.,.25,.62),re); float body=hull*mix(.55,1.,vI.z); float a=max(body,max(wake,glow*.8)); vec3 k=(body>.3?mix(c,vec3(1.),.12+vSel*.6):wc)*1.25;
        if(uModel>.01){
          // Express waves in hull lengths, so the two sides meet the bow and stern.
          float X=x*.36,Y=abs(y)*.36, b=.46-X, aft=max(0.,b-.90);
          vec2 uv=vec2(X+uT*.18+vI.x*.37,y*.36);
          float broad=ns(uv*vec2(20.,34.));
          float specks=ns(uv*vec2(132.,180.));
          float n=.46*broad+.54*specks;
          float off=(n-.5)*(.022+.06*aft);
          float beam=.073*smoothstep(-.02,.185,b);
          float hullMask=smoothstep(-.06,.02,b)*(1.-smoothstep(.88,1.04,b));
          float shadow=(1.-smoothstep(.045,.15,Y+off))*hullMask;
          if(vSel>.5||vI.y>2.5||wait>.5) {
            // A broken reflection under the selected hull, softened by ripples.
            vec2 surface=vec2(X,y*.36)+vec2(off,.12*(specks-.5));
            for(int i=1;i<=4;i++) {
              float f=float(i)*.1;
              vec2 q=abs(surface-vEye*f+vec2(.036,0.))-vec2(.426,.065);
              float silhouette=1.-smoothstep(-.03,.047,max(q.x,q.y));
              shadow=max(shadow,silhouette*(1.-f*2.15)*(.73+.38*n));
            }
          }
          float contact=(1.-smoothstep(.002,.027,abs(Y-beam+off)))*hullMask;
          float churn=(1.-smoothstep(.035,.078+.073*aft,Y+off))*
            smoothstep(.83,.96,b)*exp(-.98*aft);
          float cut=Y-.012-min(b,.16)*.47-max(0.,b-.16)*.145+off;
          float arm=(1.-smoothstep(.002,.021+.015*max(0.,b),abs(cut)))*
            smoothstep(-.02,.04,b)*exp(-.90*max(b,0.));
          float eddy=abs(Y-.062-aft*.23+off);
          float trail=(1.-smoothstep(.003,.028+aft*.02,eddy))*exp(-1.3*aft)*smoothstep(.84,1.,b);
          float f=contact*.85+churn*.96+arm+trail*.87;
          float foam=min(1.,f*(.14+1.50*smoothstep(.22,.80,n)))*(1.-wait)*(1.-step(2.5,vI.y))*(1.-smoothstep(2.4,3.35,b));
          float opacity=max(foam,.84*shadow);
          vec3 spray=mix(vec3(.065,.30,.34),vec3(.86,.95,1.),smoothstep(.1,.45,foam+.24*n));
          spray*=mix(vec3(.035,.05,.08),vec3(1.,.95,.89),vLight);
          k=mix(k,mix(vec3(.003,.013,.028),spray,foam/max(opacity,.0001)),uModel);
          a=mix(a,opacity,uModel);
        }
        gl_FragColor=vec4(k,a*vA); }` });
    this.hulls = new Hulls(shared, { uPx: this.mat.uniforms.uPx }); this.mesh = new Mesh(this.g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
  private previewing = false;
  clear() { this.tracks = []; this.past = []; this.previewing = false; }
  /** `at` is the day the message was sent, which lets the timeline replay old courses */
  set(list: Voyage[], at: number) {
    for (const v of list) {
      const t = makeTrack(this.w, v, at), h = (this.past[v.id] ??= []);
      while (h.length && h.at(-1)!.at >= at) h.pop();
      h.push(t);
      if (h.length > 60) h.shift();
      if (!this.previewing) this.tracks[v.id] = t;
    }
    this.g.instanceCount = Math.min(this.tracks.length, this.pos.length / 3);
  }
  /** A case may show the whole ocean or just one quay. Its voyages never
   * enter the free simulation's history. Restore from the last live frames. */
  preview(list: Voyage[] | null) {
    this.previewing = list != null;
    this.tracks = [];
    if (!list) {
      this.replay(null);
    } else {
      for (const v of list) this.tracks[v.id] = makeTrack(this.w, v, v.t0);
    }
    this.inf.fill(0);
    this.g.instanceCount = this.tracks.length;
  }
  /** Vessels actually submitted to the solid hull renderer, keyed by id. */
  readonly rendered = new Map<number, number>();
  /** Give a specific arrival the centre berth before sampling the other ships. */
  alongside = -1;
  focusPort = -1;
  /** Negative for a normal call. A missed call reserves one illustrative
   * berth and never enters tracks, picking, loading or the economy. */
  missingClass = -1;
  mooring = 1;
  private water = new Vector3();
  readonly unloading = new Map<number, number>();
  /** One four-bit ship class per occupied berth, zero for no ship or a
   * container berth. Only drawn hulls can change the equipment on shore. */
  readonly fittings = new Map<number, number>();
  /** Close to the water the hull is much wider than its marker. Cast a
   * single ray into each visible ship's local space, including moored ships. */
  pickHull(eye: Vector3, direction: Vector3) {
    const ray = new Ray(), p = new Vector3(), up = new Vector3(), f = new Vector3(), side = new Vector3();
    const box = new Box3(new Vector3(-.5, -.015, -.089), new Vector3(.5, .17, .089));
    let best = -1, distance = Infinity;
    for (const [k, length] of this.rendered) {
      up.fromArray(this.pos, 3*k).normalize();
      p.copy(eye).addScaledVector(up, -1.00026);
      if (p.dot(direction) > length || up.dot(eye) < .999) continue;
      f.fromArray(this.dir, 3*k).normalize();
      side.crossVectors(f, up).normalize();
      ray.origin.set(p.dot(f), p.dot(up), p.dot(side)).divideScalar(length);
      ray.direction.set(direction.dot(f), direction.dot(up), direction.dot(side)).normalize();
      if (!ray.intersectBox(box, p)) continue;
      const d = p.distanceTo(ray.origin) * length;
      if (d < distance) { best = k; distance = d; }
    }
    return best;
  }
  static along(v: Voyage, L: number, t: number) { let d = Math.max(0, t - v.t0) * v.speed; if (v.stop >= 0 && d > v.stop) d = !(t >= v.resume) ? v.stop : v.stop + Math.max(0, Math.min(d - v.stop, (t - v.resume) * v.speed)); return Math.min(d, L); }
  /** shows the fleet as it sailed on an earlier day, or live when `day` is null */
  replay(day: number | null) { for (let k = 0; k < this.past.length; k++) { const h = this.past[k]; if (!h?.length) continue; let i = h.length - 1; if (day != null) while (i > 0 && h[i].at > day) i--; this.tracks[k] = h[i]; } }
  update(t: number, real: number) {
    const { pos, dir, inf, cam, model } = this, cl = Math.hypot(cam.x, cam.y, cam.z), near = model > 0.01; if (near) { this.hulls.begin(); this.slots.clear(); }
    this.rendered.clear();
    this.unloading.clear();
    this.fittings.clear();
    if (near && this.missingClass>=0 && this.focusPort>=0 && this.berth) {
      const len = Math.min(.0026,this.len), {bp,bd}=this;
      if (this.berth(this.focusPort,0,len,bp,bd)) {
        this.slots.set(this.focusPort,1);
        this.fittings.set(this.focusPort,this.missingClass);
        this.hulls.push(this.missingClass,bp.x*1.00026,bp.y*1.00026,bp.z*1.00026,
          bd.x,bd.y,bd.z,len*.96,model,.4,0,-1,.5);
      }
    }
    let aboard = near && this.aboard && this.sel >= 0;
    if (aboard) {
      // The camera and its target both refer to the previous displayed frame.
      this.sight.start.copy(cam);
      this.sight.end.fromArray(pos, this.sel * 3).setLength(1.00026);
      const length = this.sight.distanceSq();
      aboard = length > 1e-12 && length < .08 ** 2;
    }
    // Sample the tracked ship first so the visibility check below is also
    // correct when a single frame spans several ship lengths.
    const first = aboard ? this.sel : this.tracks[this.alongside]?.v.nodes.length === 0 ? this.alongside : -1;
    for (let j = 0; j < this.tracks.length; j++) {
      const k = first < 0 ? j : j === 0 ? first : j === first ? 0 : j;
      const T = this.tracks[k]; if (!T) continue; const { v, xyz, cum } = T, n = cum.length, L = cum[n - 1];
      if (n < 2) { // in port: lies alongside while there is a berth free
        inf[4 * k + 3] = 0;
        if (!near || !this.berth) continue;
        const q = this.slots.get(v.to) ?? 0, len = Math.min(.0026, this.len);
        if (!this.berth(v.to, q, len, this.bp, this.bd)) continue;
        this.slots.set(v.to, q + 1);
        const b = this.bp, d = this.bd;
        const approaching = k===this.alongside && this.mooring<1;
        if (approaching) {
          // Keep the stern outside the adjacent berth until the bow is
          // parallel. The last few metres are a slow lateral movement.
          const t=this.mooring, drag=1-t, water=this.water.crossVectors(d,b).normalize();
          b.addScaledVector(d,-.34*len*drag*drag)
            .addScaledVector(water,.302*len*drag*drag*(1+2*t)).normalize();
          d.addScaledVector(water,-.19*drag*drag).normalize();
        }
        b.toArray(pos, 3 * k);
        d.toArray(dir, 3 * k);
        if (b.distanceTo(cam) < (cl - 1) * 3.2 + .02) {
          const alpha = aboard && k !== this.sel ? this.opacity(b.x, b.y, b.z) : 1;
          const hero = k === this.alongside || (q === 0 && v.to === this.focusPort);
          if (alpha > .02) {
            // Type 3 emits a contact shadow and broken reflection, never a wake.
            inf[4*k] = v.cls; inf[4*k+1] = 3; inf[4*k+2] = .4;
            inf[4*k+3] = alpha * Math.max(0, model * 2 - 1);
            if (!approaching && v.cls === 0 && v.laden) this.unloading.set(v.to, (this.unloading.get(v.to) ?? 0) | 1 << q);
            if (v.cls !== 0) this.fittings.set(v.to, (this.fittings.get(v.to) ?? 0) | v.cls << (4*q));
            this.rendered.set(k, len * .96);
            this.hulls.push(v.cls, b.x * 1.00026, b.y * 1.00026, b.z * 1.00026,
              d.x, d.y, d.z, len * .96, model * alpha, .4, 0, hero ? 1 : 0, .5, hero);
          }
        }
        continue;
      }
      const s = Vessels.along(v, L, t); let i = T.i; if (cum[i - 1] > s) i = 1; while (i < n - 1 && cum[i] < s) i++; T.i = i;
      const seg = cum[i] - cum[i - 1], f = seg > 0 ? (s - cum[i - 1]) / seg : 0, o = seg / KM, so = Math.sin(o), a = so > 1e-6 ? Math.sin((1 - f) * o) / so : 1 - f, b = so > 1e-6 ? Math.sin(f * o) / so : f, A = 3 * i - 3, B = 3 * i;
      let x = a * xyz[A] + b * xyz[B], y = a * xyz[A + 1] + b * xyz[B + 1], z = a * xyz[A + 2] + b * xyz[B + 2];
      let dx = xyz[B] - xyz[A], dy = xyz[B + 1] - xyz[A + 1], dz = xyz[B + 2] - xyz[A + 2]; const q = dx * x + dy * y + dz * z; dx -= q * x; dy -= q * y; dz -= q * z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      // keep to starboard, spreading out in open water and closing up near turning points and straits
      const room = Math.min(1, Math.min(s - cum[i - 1], cum[i] - s) / 420), h = ((k * 0.61803) % 1), off = (0.00025 + (0.0012 + h * h * 0.0115) * room); const rx = dy * z - dz * y, ry = dz * x - dx * z, rz = dx * y - dy * x;
      x += rx * off; y += ry * off; z += rz * off; pos[3 * k] = x; pos[3 * k + 1] = y; pos[3 * k + 2] = z; dir[3 * k] = dx; dir[3 * k + 1] = dy; dir[3 * k + 2] = dz;
      if (aboard && k === this.sel) {
        this.sight.start.sub(this.sight.end);
        this.sight.end.set(x, y, z).setLength(1.00026);
        this.sight.start.add(this.sight.end);
      }
      const waiting = v.stop >= 0 && s >= v.stop - 0.5 && !(t >= v.resume), show = this.filter < 0 || (this.filter === 0 ? v.cls === 0 || v.cls === 4 : this.filter === 1 ? v.cls === 1 || v.cls === 2 : v.cls === 3) ? 1 : 0;
      inf[4 * k] = v.cls; inf[4 * k + 1] = waiting ? 1 : v.status === 2 ? 2 : 0; inf[4 * k + 2] = v.laden ? 1 : 0; inf[4 * k + 3] = show * Math.max(0, Math.min(1, v.departed < v.t0 ? 1 : (s - 4) / 60, (L - s - 4) / 60)) * (waiting && !near ? 0.75 + 0.25 * Math.sin(real * 3 + h * 6) : 1);
      if (aboard && k !== this.sel && show) inf[4 * k + 3] *= this.opacity(x, y, z);
      if (near && inf[4 * k + 3] > 0.02) { const d = Math.hypot(x - cam.x, y - cam.y, z - cam.z); if (d < (cl - 1) * 3.2 + 0.02 && x * cam.x + y * cam.y + z * cam.z > 0.99) { const u = 1.00026 / Math.hypot(x, y, z); this.rendered.set(k, this.len * (0.8 + 0.35 * h)); this.hulls.push(v.cls, x * u, y * u, z * u, dx, dy, dz, this.len * (0.8 + 0.35 * h), model * Math.min(1, inf[4 * k + 3] * 1.4), v.laden ? 1 : 0, waiting ? 1 : 0, k === this.sel ? 1 : 0, h, this.aboard); } }
    }
    if (near) this.hulls.end(); else this.hulls.group.visible = false; this.P.needsUpdate = this.D.needsUpdate = this.I.needsUpdate = true;
  }
}
